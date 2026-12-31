// @refresh reset — remonter App après modification HMR : aucun état de hook périmé.
import { hideAllInlineGoogleAds } from "./monetization/inlineAdMob";
import { removeNativeBanner } from "./monetization/nativeAdMob";
import SpiderChallenge from './pages/SpiderChallenge';
import { flushSync } from "react-dom";
import { reconcileLocalProfiles, readProfileDeletions, rememberProfileDeletions } from "./lib/localProfileReconcile";
// @ts-nocheck
// ============================================
// src/App.tsx — Navigation + wiring propre (v5 sécurisé)
// Fix: "Lancer partie" n'affiche plus la dernière reprise
// + Intégration pages Training (menu / play / stats)
// + X01Play V3 en parallèle du X01 actuel
// + Stats : bouton menu => StatsShell (menu), puis StatsHub (détails)
// + Stats Online : StatsOnline (détails ONLINE)
// + Stats Cricket : StatsCricket (vue dédiée Cricket)
// + SyncCenter : export/import des stats locales
// + Account bridge : au premier lancement sans profil actif,
//   on redirige vers Profils > Mon profil (connexion / création compte).
//
// ✅ NEW (PROD Auth): callback email Supabase + reset password
// - Supporte liens : /#/auth/callback  et  /#/auth/reset
// - Détecte le hash au boot + hashchange
// - Évite le chaos "otp_expired/access_denied" côté app
//
// ✅ NEW: SPLASH SCREEN (logo + jingle) au boot (WEB/PWA)
// - Pop + bounce + glow + sparkle
// - Audio best-effort (autoplay peut être bloqué par navigateur)
// - Durée ~ 1350ms, puis app normale
//
// ✅ NEW: AUDIO PERSISTANT (overflow) -> la musique ne s'arrête pas au changement de page
// - On monte un <audio id="dc-splash-audio"> AU NIVEAU AppRoot (ne se démonte pas)
// - SplashScreen pilote ce player global (au lieu d'avoir son <audio> interne)
//
// ✅ NEW: CRASH CATCHER (affiche l'erreur au lieu de "Aïe aïe aïe")
// - Wrap l'app avec <CrashCatcher> pour capturer erreurs React + window.error + unhandledrejection
//
// ✅ PATCH D: AUTH UNIQUE
// - On garde AuthOnlineProvider
// - On enlève définitivement tout AuthProvider/AuthSessionProvider legacy
//
// ✅ NEW: ROUTE SPECTATOR
// - Ajout Tab "spectator"
// - Ajout import SpectatorPage
// - Ajout case "spectator" => <SpectatorPage .../>
//
// ✅ NEW: ROUTE GAME SELECT (multisports)
// - Ajout Tab "gameSelect"
// - Ajout import GameSelect
// - App démarre sur gameSelect (si profil OK)  ✅ IMPORTANT: TOUJOURS GameSelect après intro
//
// ✅ NEW: SPORT-AWARE + PÉTANQUE
// - Ajout SportProvider/useSport
// - Home global (non sport-aware)
// - Games sport-aware (Pétanque -> PetanqueHub)
// - Boot : GameSelect TOUJOURS (même si sport déjà choisi)
// - Ajout Tab "petanque_play" + route
//
// ✅ NEW (OBLIGATOIRE): TABS PÉTANQUE (menu/config/play)
// - Ajout Tab "petanque_menu" / "petanque_config" / "petanque_play"
// - Ajout imports PetanqueMenuGames / PetanqueConfig / PetanquePlay
// - Ajout cases dans switch(tab)
//
// ✅ PATCH (IMPORTANT): SPORT SWITCH RUNTIME (sans reload / sans relancer intro)
// - Settings dispatch "dc:sport-change"
// - App écoute et met à jour le sport actif runtime + SportContext (si dispo)
// - Résout: "cliquer Fléchettes dans Settings -> home Pétanque".
//
// ✅ NEW (STATS PÉTANQUE) — EXACT STATSHELL UI
// - On NE crée PAS de CardBtn
// - On copie StatsShell -> PetanqueStatsShell (visuel identique)
// - On masque ONLINE et TRAINING côté Pétanque
// - Option B (propre) : go("petanque_stats_players"), etc. (routes créées ici, pages à créer ensuite)
// ============================================

import * as React from "react";
import { DARTS_GAMES } from "./games/dartsGameRegistry";
import { ViewerInteractiveBridgeHost } from "./lib/viewer/ViewerInteractiveBridgeHost";
import { isSamsungTvNativeAppMode, readSamsungTvNativeAppBoot } from "./tv/samsung/tvNativeAppBridge";
import { installViewerPhoneAudioRelay } from "./lib/viewer/viewerAudioBridge";
import "./styles/mss-universal-landscape-v242.css";
import "./styles/mss-landscape-fit-v248.css";
const { useEffect, useMemo, useState, useRef, useCallback } = React;
import { migrateLocalStorageToIndexedDB } from "./lib/storageMigration";
import { rehydrateSupabaseSession } from "./lib/onlineSessionFix";
import { bootstrapNasRestore } from "./lib/nasBootstrapRestore";
import { markNasSyncDirty, pushNasSyncDirtyReason } from "./lib/manualNasSync";
import { enforceSafeAvatarDataUrl } from "./lib/avatarSafe";
import { setAvatarCache } from "./lib/avatarCache";
import { mirrorAvatarFallbackToR2 } from "./lib/avatarR2Fallback";
import { hydrateStoreMediaUrls } from "./lib/mediaSync";
import { botAvatarMediaKey, captureUserMediaFallback, hydrateStoreUserMedia, profileAvatarMediaKey } from "./lib/userMediaFallback";
import { logProfileStabilityAudit, profileStabilityFingerprint } from "./lib/profileStabilityAudit";
import BottomNav from "./components/BottomNav";
import NavigationBackgroundMusic from "./components/NavigationBackgroundMusic";
import { setMusicAccountOwner } from "./lib/musicAccountPlaylists";
import { clearExternalMusicSelection } from "./lib/audioPreferences";
import GlobalMessengerCallBridge from "./components/GlobalMessengerCallBridge";
import RunningActiveSessionDock from "./components/RunningActiveSessionDock";
// The global collectible overlay is optional; a failed lazy load must not take down GameSelect.
const GlobalCollectibleUnlockNotifier = React.lazy(() =>
  import("./components/GlobalCollectibleUnlockNotifier").catch((error: unknown) => {
    console.warn("[Collectibles] Notification module unavailable until reload.", error);
    return { default: () => null };
  })
);
import SportQuickSwitch from "./components/SportQuickSwitch";
import DartsConfigGuideBoundary from "./components/DartsConfigGuideBoundary";
import PlayLandscapeAutoLayout from "./components/gameplay/PlayLandscapeAutoLayout";
import LandscapePageFitBridge from "./components/gameplay/LandscapePageFitBridge";
import ChoiceStartOrderModal from "./components/ChoiceStartOrderModal";
import X01DoublesPreMatchModal from "./components/X01DoublesPreMatchModal";
import { usesFixedDoublesOrder } from "./lib/x01v3/x01DoublesOrder";
import { readStartParticipants, applyChosenStartOrder } from "./lib/choiceStartOrder";
import { ORGANIZATION_WORKSPACE_EVENT, loadOrganizationWorkspace, type OrganizationWorkspace } from "./organizations/organizationWorkspace";
import { applyOrganizationPlayContext } from "./organizations/organizationPlayContext";
// MONETIZATION_V1
import { interceptMonetizedNavigation, markCompletedMatchForAds } from "./monetization/MonetizationManager";
import { recordFreezeNavigation } from "./lib/freezeWatch";
import { isRuntimeOffline, subscribeConnectivity } from "./lib/offlineFirstRuntime";

import AccountStart from "./pages/AccountStart";
import AuthV7Login from "./pages/AuthV7Login";
import AuthV7Signup from "./pages/AuthV7Signup";
import AuthCallback from "./pages/AuthCallback"; // si présent dans ton projet
import AuthReset from "./pages/AuthReset";

import SplashScreen from "./components/SplashScreen";
const PublicLandingPage = React.lazy(() => import("./pages/PublicLandingPage"));
const UserGuide = React.lazy(() => import("./pages/UserGuide"));
import { getStartupIntroEnabled } from "./lib/startupAudioPrefs";

// ✅ NEW: AUDIO SPLASH global (persistant)
import SplashJingle from "./assets/audio/splash_jingle.mp3";

// ✅ NEW: CRASH CATCHER (à créer dans src/components/CrashCatcher.tsx)
import CrashCatcher from "./components/CrashCatcher";
import MobileErrorOverlay from "./components/MobileErrorOverlay";

// Persistance (IndexedDB via storage.ts)
import { loadStore, saveStore, exportCloudSnapshot, importCloudSnapshot, installLocalStorageDcHook, setStorageUser, getStorageUser, getCachedLocalProfilesForSafety } from "./lib/storage";
import { setCrashContext } from "./lib/crashReporter";
import { safeJsonParse, safeJsonStringify } from "./lib/safeJson";
import { safeArray } from "./utils/safeArray";
import { filterValidHistory } from "./lib/historyGuard";
// OPFS / StorageManager — demande la persistance une fois au boot
import { ensurePersisted } from "./lib/deviceStore";
// 🔒 Garde-fou localStorage (purge legacy si trop plein)
import { purgeLegacyLocalStorageIfNeeded } from "./lib/storageQuota";

// 🚀 warmUp lite aggregator
import { warmAggOnce } from "./boot/warmAgg";

// Mode Online
import { onlineApi } from "./lib/onlineApi";
import { isNasProviderEnabled } from "./lib/serverConfig";
import { ensureLocalProfileForOnlineUser } from "./lib/accountBridge";
import { bindCanonicalAccountProfileId, getCanonicalAccountProfileFromStore, getBoundAccountProfileId } from "./lib/canonicalAccountProfile";
import { ACCOUNT_OWNED_STORE_MUTATED_EVENT, prepareAccountOwnedLocalNamespaces, startAccountOwnedDataSync } from "./lib/accountOwnedSync";


// ✅ Supabase client
import { supabase } from "./lib/supabaseClient";
import { clearPendingPkceBackup, clearPendingPkceState, clearPendingSocialAuth, consumeSocialAuthCallbackResult, getPendingSocialAuth, hasActiveSocialAuthContext, peekSocialAuthCallbackResult, restorePendingPkceVerifierIfNeeded, resumeSupabaseAuthRuntime, SOCIAL_AUTH_LABELS } from "./lib/socialAuth";

// Types
import type { Store, Profile, MatchRecord } from "./lib/types";
import type { X01ConfigV3 as X01ConfigV3Type } from "./types/x01v3";

// Pages
import GameSelect from "./pages/GameSelect";
import { dartsFamilyGameNavigation } from "./games/dartsGameFamilies";
const Home = React.lazy(() => import("./pages/Home"));
const Games = React.lazy(() => import("./pages/Games"));
const ModeNotReady = React.lazy(() => import("./pages/ModeNotReady"));
const Wave61Config = React.lazy(() => import("./pages/Wave61Config"));
const Wave61Play = React.lazy(() => import("./pages/Wave61Play"));
const X01Setup = React.lazy(() => import("./pages/X01Setup"));
const X01Play = React.lazy(() => import("./pages/X01Play"));
const X01OnlineSetup = React.lazy(() => import("./pages/X01OnlineSetup"));
const CricketPlay = React.lazy(() => import("./pages/CricketPlay"));

// ✅ KILLER (CONFIG + PLAY)
const KillerConfig = React.lazy(() => import("./pages/KillerConfig"));
const KillerPlay = React.lazy(() => import("./pages/KillerPlay"));
const KillerSummaryPage = React.lazy(() => import("./pages/KillerSummaryPage"));

// ✅ NEW: LES 5 VIES (CONFIG + PLAY)
const FiveLivesConfig = React.lazy(() => import("./pages/FiveLivesConfig"));
const FiveLivesPlay = React.lazy(() => import("./pages/FiveLivesPlay"));
const Gros6Config = React.lazy(() => import("./pages/Gros6Config"));
const Gros6Play = React.lazy(() => import("./pages/Gros6Play"));

const ShanghaiPlay = React.lazy(() => import("./pages/ShanghaiPlay"));
const LobbyPick = React.lazy(() => import("./pages/LobbyPick"));
const X01End = React.lazy(() => import("./pages/X01End"));
const AvatarCreator = React.lazy(() => import("./pages/AvatarCreator"));

const KidsPage = React.lazy(() => import("./kids/KidsPage"));
const TrainingMenu = React.lazy(() => import("./pages/TrainingMenu"));
const TrainingX01Config = React.lazy(() => import("./pages/TrainingX01Config"));
const TrainingX01Play = React.lazy(() => import("./pages/TrainingX01Play"));
const TrainingClock = React.lazy(() => import("./pages/TrainingClock"));
const TrainingModePage = React.lazy(() => import("./pages/TrainingModePage"));
import { useTrainingAutoSync } from "./training/sync/useTrainingAutoSync";
import { useAutoBackup } from "./hooks/useAutoBackup";

const ShanghaiConfigPage = React.lazy(() => import("./pages/ShanghaiConfig"));
const ShanghaiEnd = React.lazy(() => import("./pages/ShanghaiEnd"));
const ScoreRaceSummary = React.lazy(() => import("./pages/ScoreRaceSummary"));
const DartsModeSummaryPage = React.lazy(() => import("./pages/DartsModeSummaryPage"));

// ✅ NEW: WARFARE
const WarfareConfigPage = React.lazy(() => import("./pages/WarfareConfig"));
const WarfarePlay = React.lazy(() => import("./pages/WarfarePlay"));

// ✅ NEW: Battle Royale (config)
const BattleRoyaleConfigPage = React.lazy(() => import("./pages/BattleRoyaleConfig"));
const BattleRoyalePlay = React.lazy(() => import("./pages/BattleRoyalePlay"));

// ✅ NEW: Spectator
const SpectatorPage = React.lazy(() => import("./pages/SpectatorPage"));
const SportLiveHub = React.lazy(() => import("./sportsLive/SportLiveHub"));

// Historique
import { History } from "./lib/history";
import {
  stagePendingDartsFinalResult, clearPendingDartsFinalResult,
  listPendingDartsFinalResults, recoverPendingDartsFinalResult,
  type DartsFinalMode,
} from "./lib/dartsPendingFinalResults";
import { installMultisportHistoryAuthorityBridge } from "./lib/multisportHistoryAuthority";
import { getX01CriticalCheckpoint } from "./lib/x01CriticalCheckpoint";
import { recordProfileUsageFromMatch } from "./lib/profileUsage";

// ✅ DartSets localStorage store (synced into App store)
import { getAllDartSets, replaceAllDartSets, hasExplicitlyEmptyDartSets } from "./lib/dartSetsStore";

// ✅ NEW: rebuild stats cache when history changes (FAST STATS HUB)

// Stats pages
const StatsDetail = React.lazy(() => import("./pages/StatsDetail"));
const StatsOnline = React.lazy(() => import("./pages/StatsOnline"));

const Profiles = React.lazy(() => import("./pages/Profiles"));
const ProfilesBots = React.lazy(() => import("./pages/ProfilesBots"));
const FriendsPage = React.lazy(() => import("./pages/FriendsPage"));
const MessagesPage = React.lazy(() => import("./pages/MessagesPage"));
const Settings = React.lazy(() => import("./pages/Settings"));
const OrganizationsPage = React.lazy(() => import("./pages/OrganizationsPage"));
const OrganizationPublicShopPage = React.lazy(() => import("./pages/OrganizationPublicShopPage"));
const OrganizationVenueLandingPage = React.lazy(() => import("./pages/OrganizationVenueLandingPage"));
const OrganizationVenueBoardPage = React.lazy(() => import("./pages/OrganizationVenueBoardPage"));
const OrganizationWorkspaceSwitcher = React.lazy(() => import("./components/OrganizationWorkspaceSwitcher"));
const X01RecordsPage = React.lazy(() => import("./pages/X01RecordsPage"));
const StatsShell = React.lazy(() => import("./pages/StatsShell"));
const PerfectSegmentsChallengePage = React.lazy(() => import("./pages/PerfectSegmentsChallengePage"));
const PerfectSegmentsTrainingPage = React.lazy(() => import("./pages/PerfectSegmentsTrainingPage"));
const PerfectSegmentsPage = React.lazy(() => import("./pages/PerfectSegmentsPage"));
const StatsHub = React.lazy(() => import("./pages/StatsHub"));
const StorageVaultPage = React.lazy(() => import("./pages/StorageVaultPage"));

const StatsCricket = React.lazy(() => import("./pages/StatsCricket"));
const CricketMatchDetail = React.lazy(() => import("./pages/CricketMatchDetail"));
const StatsLeaderboardsPage = React.lazy(() => import("./pages/StatsLeaderboardsPage"));
const SyncCenter = React.lazy(() => import("./pages/SyncCenter"));
const TournamentsHome = React.lazy(() => import("./pages/TournamentsHome"));
const TournamentsList = React.lazy(() => import("./pages/TournamentsList"));

// TOURNOI
const TournamentCreate = React.lazy(() => import("./pages/TournamentCreate"));
const TournamentComposeTeams = React.lazy(() => import("./pages/TournamentComposeTeams"));
const TournamentView = React.lazy(() => import("./pages/TournamentView"));
const TournamentMatchPlay = React.lazy(() => import("./pages/TournamentMatchPlay"));
const TournamentRoadmap = React.lazy(() => import("./pages/TournamentRoadmap"));
const TournamentMatchResult = React.lazy(() => import("./pages/TournamentMatchResult"));

// X01 V3
const X01ConfigV3 = React.lazy(() => import("./pages/X01ConfigV3"));
const X01QuickConfig = React.lazy(() => import("./pages/X01QuickConfig"));
const QuickPartyModeConfig = React.lazy(() => import("./pages/QuickPartyModeConfig"));
const QuickBobs27Config = React.lazy(() => import("./pages/QuickBobs27Config"));
const QuickIndependentDartsConfig = React.lazy(() => import("./pages/QuickIndependentDartsConfig"));
const GameModeEntryChoice = React.lazy(() => import("./components/GameModeEntryChoice"));
const QuickSimpleRoundsConfig = React.lazy(() => import("./pages/QuickSimpleRoundsConfig"));
const QuickBattleRoyaleConfig = React.lazy(() => import("./pages/QuickBattleRoyaleConfig"));
const QuickScramConfig = React.lazy(() => import("./pages/QuickScramConfig"));
const X01PlayV3 = React.lazy(() => import("./pages/X01PlayV3"));
const ChallengeConfig = React.lazy(() => import("./pages/ChallengeConfig"));
const ChallengePlay = React.lazy(() => import("./pages/ChallengePlay"));
const ChallengeLeaderboardPage = React.lazy(() => import("./pages/ChallengeLeaderboardPage"));
const CameraScoringSetup = React.lazy(() => import("./pages/CameraScoringSetup"));
const CameraScoringCalibration = React.lazy(() => import("./pages/CameraScoringCalibration"));
const X01DeviceCameraPage = React.lazy(() => import("./pages/X01DeviceCameraPage"));
const ClosestCenterDeviceCameraPage = React.lazy(() => import("./pages/ClosestCenterDeviceCameraPage"));

// 🌟 Nouveau : SYNC / Partage stats locales

// Contexts
import { ThemeProvider, useTheme } from "./contexts/ThemeContext";
import { LangProvider } from "./contexts/LangContext";
import { StoreProvider } from "./contexts/StoreContext";
import { AudioProvider } from "./contexts/AudioContext";
import { AwenaProvider, useAwenaOptional } from "./awena/AwenaProvider";
import AwenaOverlay from "./awena/components/AwenaOverlay";
import { AuthOnlineProvider, useAuthOnline } from "./hooks/useAuthOnline";
import { replayPendingAccountSyncConflict, resolveAccountSyncConflict } from "./lib/backup/accountBackupCoordinator";
import { DevModeProvider } from "./contexts/DevModeContext";

// ✅ NEW: Sport context + Pétanque pages
import { SportProvider, useSport } from "./contexts/SportContext";
const PetanquePlay = React.lazy(() => import("./pages/petanque/PetanquePlay"));
const PetanqueHome = React.lazy(() => import("./pages/petanque/PetanqueHome"));
const PetanqueTeams = React.lazy(() => import("./pages/petanque/PetanqueTeams"));
const PetanqueTeamEdit = React.lazy(() => import("./pages/petanque/PetanqueTeamEdit"));

// ✅ NEW: Pétanque STATS — copie visuelle StatsShell (identique UI)
const PetanqueStatsShell = React.lazy(() => import("./pages/petanque/PetanqueStatsShell"));
const PetanqueStatsPlayersPage = React.lazy(() => import("./pages/petanque/PetanqueStatsPlayersPage"));
const PetanqueStatsTeamsPage = React.lazy(() => import("./pages/petanque/PetanqueStatsTeamsPage"));
const PetanqueStatsLeaderboardsPage = React.lazy(() => import("./pages/petanque/PetanqueStatsLeaderboardsPage"));
const PetanqueStatsMatchesPage = React.lazy(() => import("./pages/petanque/PetanqueStatsMatchesPage"));
const PetanqueStatsHistoryPage = React.lazy(() => import("./pages/petanque/PetanqueStatsHistoryPage"));
const ClosestCenterHistoryDetail = React.lazy(() => import("./pages/ClosestCenterHistoryDetail"));

const PetanqueTournamentsHome = React.lazy(() => import("./pages/petanque/PetanqueTournamentsHome"));
const PetanqueTournamentCreate = React.lazy(() => import("./pages/petanque/PetanqueTournamentCreate"));
const PetanqueTournamentView = React.lazy(() => import("./pages/petanque/PetanqueTournamentView"));
const PetanqueTournamentMatchScore = React.lazy(() => import("./pages/petanque/PetanqueTournamentMatchScore"));

// ✅ NEW: Pétanque flow (menu/config/play)
const PetanqueMenuGames = React.lazy(() => import("./pages/petanque/PetanqueMenuGames"));
const PetanqueConfig = React.lazy(() => import("./pages/petanque/PetanqueConfig"));

// ✅ NEW: Baby-Foot (LOCAL)
const AxePlay = React.lazy(() => import("./pages/axe/AxeLocal").then(m=>({default:m.AxePlay})));
const AxeArchive = React.lazy(() => import("./pages/axe/AxeLocal").then(m=>({default:m.AxeArchive})));
const PrecisionSportPage = React.lazy(() => import("./pages/precisionSports/PrecisionSportPage"));
const BowlingTenpinPlay = React.lazy(() => import("./pages/bowling/BowlingTenpinPlay"));
const BowlingTenpinStats = React.lazy(() => import("./pages/bowling/BowlingTenpinStats"));
const BowlingTenpinHistory = React.lazy(() => import("./pages/HistoryPage"));

const TossitHome = React.lazy(() => import("./pages/tossit/TossitHome"));
const TossitMenu = React.lazy(() => import("./pages/tossit/TossitScreens").then((m) => ({ default: m.TossitMenu })));
const TossitConfig = React.lazy(() => import("./pages/tossit/TossitScreens").then((m) => ({ default: m.TossitConfig })));
const TossitPlay = React.lazy(() => import("./pages/tossit/TossitScreens").then((m) => ({ default: m.TossitPlay })));
const TossitStats = React.lazy(() => import("./pages/tossit/TossitScreens").then((m) => ({ default: m.TossitStats })));
const BabyFootHome = React.lazy(() => import("./pages/babyfoot/BabyFootHome"));
const BabyFootMenuGames = React.lazy(() => import("./pages/babyfoot/BabyFootMenuGames"));
const BabyFootConfig = React.lazy(() => import("./pages/babyfoot/BabyFootConfig"));
const BabyFootPlay = React.lazy(() => import("./pages/babyfoot/BabyFootPlay"));
const BabyFootEndPage = React.lazy(() => import("./pages/babyfoot/BabyFootEndPage"));
const BabyFootTeams = React.lazy(() => import("./pages/babyfoot/BabyFootTeams"));
const BabyFootTeamEdit = React.lazy(() => import("./pages/babyfoot/BabyFootTeamEdit"));
const BabyFootStatsShell = React.lazy(() => import("./pages/babyfoot/BabyFootStatsShell"));
const BabyFootStatsHistoryPage = React.lazy(() => import("./pages/babyfoot/BabyFootStatsHistoryPage"));
const BabyFootStatsCenterPage = React.lazy(() => import("./pages/babyfoot/BabyFootStatsCenterPage"));
const BabyFootStatsTeamsPage = React.lazy(() => import("./pages/babyfoot/BabyFootStatsTeamsPage"));
const BabyFootLeagueHome = React.lazy(() => import("./pages/babyfoot/BabyFootLeagueHome"));
const BabyFootCompetitionHome = React.lazy(() => import("./pages/babyfoot/BabyFootCompetitionHome"));

// ✅ NEW: Ping-Pong (LOCAL)
const PingPongHome = React.lazy(() => import("./pages/pingpong/PingPongHome"));
const PingPongMenuGames = React.lazy(() => import("./pages/pingpong/PingPongMenuGames"));
const PingPongConfig = React.lazy(() => import("./pages/pingpong/PingPongConfig"));
const PingPongPlay = React.lazy(() => import("./pages/pingpong/PingPongPlay"));
const PingPongTraining = React.lazy(() => import("./pages/pingpong/PingPongTraining"));
const PingPongStatsShell = React.lazy(() => import("./pages/pingpong/PingPongStatsShell"));
const PingPongStatsHistoryPage = React.lazy(() => import("./pages/pingpong/PingPongStatsHistoryPage"));
const PingPongMatchDetail = React.lazy(() => import("./pages/pingpong/PingPongMatchDetail"));

// ✅ NEW: Mölkky (LOCAL — sans bots)
const MolkkyHome = React.lazy(() => import("./pages/molkky/MolkkyHome"));
const MolkkyMenuGames = React.lazy(() => import("./pages/molkky/MolkkyMenuGames"));
const MolkkyConfig = React.lazy(() => import("./pages/molkky/MolkkyConfig"));
const MolkkyPlay = React.lazy(() => import("./pages/molkky/MolkkyPlay"));
const MolkkyStatsShell = React.lazy(() => import("./pages/molkky/MolkkyStatsShell"));
const MolkkyStatsHistoryPage = React.lazy(() => import("./pages/molkky/MolkkyStatsHistoryPage"));
const MolkkyStatsLeaderboardsPage = React.lazy(() => import("./pages/molkky/MolkkyStatsLeaderboardsPage"));
const MolkkyStatsPlayersPage = React.lazy(() => import("./pages/molkky/MolkkyStatsPlayersPage"));
const MolkkyStatsLocalsPage = React.lazy(() => import("./pages/molkky/MolkkyStatsLocalsPage"));

// ✅ NEW: DICE GAME flow (LOCAL)
const DiceHome = React.lazy(() => import("./pages/dice/DiceHome"));
const DiceMenuGames = React.lazy(() => import("./pages/dice/DiceMenuGames"));
const DiceConfig = React.lazy(() => import("./pages/dice/DiceConfig"));
const DicePlay = React.lazy(() => import("./pages/dice/DicePlay"));
const DiceYamsConfig = React.lazy(() => import("./pages/dice/DiceYamsConfig"));
const DiceYamsPlay = React.lazy(() => import("./pages/dice/DiceYamsPlay"));
const DiceFarkleConfig = React.lazy(() => import("./pages/dice/DiceFarkleConfig"));
const Dice421Config = React.lazy(() => import("./pages/dice/Dice421Config"));
const DicePokerConfig = React.lazy(() => import("./pages/dice/DicePokerConfig"));
const DiceSoonPlay = React.lazy(() => import("./pages/dice/DiceSoonPlay"));
const FootHome = React.lazy(() => import("./pages/foot/FootHome"));
const FootMenuGames = React.lazy(() => import("./pages/foot/FootMenuGames"));
const FootConfig = React.lazy(() => import("./pages/foot/FootConfig"));
const FootPlay = React.lazy(() => import("./pages/foot/FootPlay"));

// ✅ RUNNING (WEB/PWA BETA — volontairement hors whitelist Android Store V1)
const RunningHome = React.lazy(() => import("./pages/running/RunningHome"));
const RunningModule = React.lazy(() => import("./pages/running/RunningModule"));
const RunningPlanCenter = React.lazy(() => import("./pages/running/RunningPlanCenter"));
const RunningStatsPage = React.lazy(() => import("./pages/running/RunningStatsPage"));

// ✅ FIT PERF — musculation / salle / performance
const FitPerfHome = React.lazy(() => import("./pages/fit/FitPerfHome"));
const EsportsHub = React.lazy(() => import("./pages/esports/EsportsHub"));
import { isPrecisionSport, precisionGamesSection } from "./config/precisionSports";
import { isEsportsEnabledForCurrentRuntime, isAndroidStoreV1Runtime, isAndroidStoreV1SportAllowed } from "./config/androidStoreV1";
const FitPerfModule = React.lazy(() => import("./pages/fit/FitPerfModule"));
const FitPerfPlan = React.lazy(() => import("./pages/fit/FitPerfPlan"));
const FitPerfStatsPage = React.lazy(() => import("./pages/fit/FitPerfStatsPage"));
const MultisportAgendaPage = React.lazy(() => import("./pages/agenda/MultisportAgendaPage"));

// Dev helper
import { installHistoryProbe } from "./dev/devHistoryProbe";
const DartsModeConfig = React.lazy(() => import("./pages/modes/DartsModeConfig"));
const DartsModePlay = React.lazy(() => import("./pages/modes/DartsModePlay"));

// ✅ NEW: Darts modes (Config + Play) — MVP pages (câblage dédié)
const HalveItConfig = React.lazy(() => import("./pages/HalveItConfig"));
const HalveItPlay = React.lazy(() => import("./pages/HalveItPlay"));
const CountUpConfig = React.lazy(() => import("./pages/CountUpConfig"));
const DefiConfig = React.lazy(() => import("./pages/DefiConfig"));
const DefiPlay = React.lazy(() => import("./pages/DefiPlay"));
const CountUpPlay = React.lazy(() => import("./pages/CountUpPlay"));
const PrisonerConfig = React.lazy(() => import("./pages/PrisonerConfig"));
const PrisonerPlay = React.lazy(() => import("./pages/PrisonerPlay"));
const SuperBullConfig = React.lazy(() => import("./pages/SuperBullConfig"));
const SuperBullPlay = React.lazy(() => import("./pages/SuperBullPlay"));
const ShooterConfig = React.lazy(() => import("./pages/ShooterConfig"));
const ShooterPlay = React.lazy(() => import("./pages/ShooterPlay"));
const DartsRacerConfig = React.lazy(() => import("./pages/DartsRacerConfig"));
const DartsRacerPlay = React.lazy(() => import("./pages/DartsRacerPlay"));
const Top10Config = React.lazy(() => import("./pages/Top10Config"));
const Top10Play = React.lazy(() => import("./pages/Top10Play"));
const TicTacToeConfig = React.lazy(() => import("./pages/TicTacToeConfig"));
const TicTacToePlay = React.lazy(() => import("./pages/TicTacToePlay"));
const KnockoutConfig = React.lazy(() => import("./pages/KnockoutConfig"));
const QuickKnockoutConfig = React.lazy(() => import("./pages/QuickKnockoutConfig"));
const KnockoutPlay = React.lazy(() => import("./pages/KnockoutPlay"));
const Bobs27Config = React.lazy(() => import("./pages/Bobs27Config"));
const Bobs27Play = React.lazy(() => import("./pages/Bobs27Play"));
const BowlingConfig = React.lazy(() => import("./pages/BowlingConfig"));
const BowlingPlay = React.lazy(() => import("./pages/BowlingPlay"));
const ScramConfig = React.lazy(() => import("./pages/ScramConfig"));
const ScramPlay = React.lazy(() => import("./pages/ScramPlay"));
const GolfConfig = React.lazy(() => import("./pages/GolfConfig"));
const GolfPlay = React.lazy(() => import("./pages/GolfPlay"));
const BaseballConfig = React.lazy(() => import("./pages/BaseballConfig"));
const BaseballPlay = React.lazy(() => import("./pages/BaseballPlay"));
const AttrapeMoiConfig = React.lazy(() => import("./pages/AttrapeMoiConfig"));
const AttrapeMoiPlay = React.lazy(() => import("./pages/AttrapeMoiPlay"));
const PresidentConfig = React.lazy(() => import("./pages/PresidentConfig"));
const PresidentPlay = React.lazy(() => import("./pages/PresidentPlay"));
const KiloDeMerdeConfig = React.lazy(() => import("./pages/KiloDeMerdeConfig"));
const KiloDeMerdePlay = React.lazy(() => import("./pages/KiloDeMerdePlay"));
const Game170Config = React.lazy(() => import("./pages/Game170Config"));
const Game170Play = React.lazy(() => import("./pages/Game170Play"));
const FootballConfig = React.lazy(() => import("./pages/FootballConfig"));
const FootballPlay = React.lazy(() => import("./pages/FootballPlay"));
const BatardConfig = React.lazy(() => import("./pages/batard/BatardConfig"));
const FunGagesConfig = React.lazy(() => import("./pages/FunGagesConfig"));
const FunGagesPlay = React.lazy(() => import("./pages/FunGagesPlay"));
const BatardPlay = React.lazy(() => import("./pages/batard/BatardPlay"));
const CapitalConfig = React.lazy(() => import("./pages/CapitalConfig"));
const CapitalPlay = React.lazy(() => import("./pages/CapitalPlay"));
const LoterieConfig = React.lazy(() => import("./pages/LoterieConfig"));
const LoteriePlay = React.lazy(() => import("./pages/LoteriePlay"));
const JdcConfig = React.lazy(() => import("./pages/JdcConfig"));
const JdcPlay = React.lazy(() => import("./pages/JdcPlay"));
const JdcQuickConfig = React.lazy(() => import("./pages/JdcQuickConfig"));
const JdcSummary = React.lazy(() => import("./pages/JdcSummary"));
const HappyMilleConfig = React.lazy(() => import("./pages/HappyMilleConfig"));
const HappyMillePlay = React.lazy(() => import("./pages/HappyMillePlay"));
const RugbyConfig = React.lazy(() => import("./pages/RugbyConfig"));
const RugbyPlay = React.lazy(() => import("./pages/RugbyPlay"));
const DepartementsConfig = React.lazy(() => import("./pages/DepartementsConfig"));
const DepartementsPlay = React.lazy(() => import("./pages/DepartementsPlay"));
const SpiderConfig = React.lazy(() => import("./pages/SpiderConfig"));
const SpiderPlay = React.lazy(() => import("./pages/SpiderPlay"));
const DartsFirefighterConfig = React.lazy(() => import("./pages/DartsFirefighterConfig"));
const DartsFirefighterPlay = React.lazy(() => import("./pages/DartsFirefighterPlay"));
const DartsPokerConfig = React.lazy(() => import("./pages/DartsPokerConfig"));
const DartsPokerPlay = React.lazy(() => import("./pages/DartsPokerPlay"));
const CargoConfig = React.lazy(() => import("./pages/CargoConfig"));
const CargoPlay = React.lazy(() => import("./pages/CargoPlay"));
const OceanControlConfig = React.lazy(() => import("./pages/OceanControlConfig"));
const OceanControlPlay = React.lazy(() => import("./pages/OceanControlPlay"));
const CastleConfig = React.lazy(() => import("./pages/CastleConfig"));
const CastlePlay = React.lazy(() => import("./pages/CastlePlay"));
const GotchaConfig = React.lazy(() => import("./pages/GotchaConfig"));
const GotchaPlay = React.lazy(() => import("./pages/GotchaPlay"));
const HareHoundsConfig = React.lazy(() => import("./pages/HareHoundsConfig"));
const HareHoundsPlay = React.lazy(() => import("./pages/HareHoundsPlay"));
const PenduConfig = React.lazy(() => import("./pages/PenduConfig"));
const PenduPlay = React.lazy(() => import("./pages/PenduPlay"));
const MenteurConfig = React.lazy(() => import("./pages/MenteurConfig"));
const MenteurPlay = React.lazy(() => import("./pages/MenteurPlay"));
const CradosConfig = React.lazy(() => import("./pages/CradosConfig"));
const CradosPlay = React.lazy(() => import("./pages/CradosPlay"));
const BssKingConfig = React.lazy(() => import("./pages/BssKingConfig"));
const BssKingPlay = React.lazy(() => import("./pages/BssKingPlay"));
const FiftyOneByFiveConfig = React.lazy(() => import("./pages/FiftyOneByFiveConfig"));
const FiftyOneByFivePlay = React.lazy(() => import("./pages/FiftyOneByFivePlay"));
const LooperConfig = React.lazy(() => import("./pages/LooperConfig"));
const LooperPlay = React.lazy(() => import("./pages/LooperPlay"));
const CallThreeConfig = React.lazy(() => import("./pages/CallThreeConfig"));
const CallThreePlay = React.lazy(() => import("./pages/CallThreePlay"));
const SteeplechaseConfig = React.lazy(() => import("./pages/SteeplechaseConfig"));
const SteeplechasePlay = React.lazy(() => import("./pages/SteeplechasePlay"));
const PtitHunConfig = React.lazy(() => import("./pages/PtitHunConfig"));
const PtitHunPlay = React.lazy(() => import("./pages/PtitHunPlay"));
const ClosestCenterConfig = React.lazy(() => import("./pages/ClosestCenterConfig"));
const ClosestCenterPlay = React.lazy(() => import("./pages/ClosestCenterPlay"));
const EnculetteConfig = React.lazy(() => import("./pages/EnculetteConfig"));
const EnculettePlay = React.lazy(() => import("./pages/EnculettePlay"));
const CastJoinPage = React.lazy(() => import("./pages/cast/CastJoinPage"));
const CastHostPage = React.lazy(() => import("./pages/cast/CastHostPage"));
const CastScreen = React.lazy(() => import("./pages/cast/CastScreen"));
const ViewerHost = React.lazy(() => import("./pages/viewer/ViewerHost"));
const ViewerJoin = React.lazy(() => import("./pages/viewer/ViewerJoin"));
const ViewerDisplay = React.lazy(() => import("./pages/viewer/ViewerDisplay"));
import { trackRender, trackRoute } from "./lib/diagnosticPro";
import { runtimeDiag, diagMarkStart, diagMarkEnd } from "./lib/runtimeDiag";
import { getRuntimePlatform } from "./lib/nativePlatform";
import { installProfilesDiag, profilesDiagIncrement, profilesDiagLog, diffShallow } from "./lib/profilesDiag";
import { loadBots as loadStoredBots, saveBots as saveStoredBots } from "./lib/bots";
import { startCrashGuard, crashGuardTrackRender, crashGuardTrackRoute } from "./lib/crashGuard";
import { refreshTournamentProfileSnapshots } from "./lib/tournaments/profileSnapshots";
import { listTournamentsLocalAsync, getTournamentLocal, upsertTournamentLocal } from "./lib/tournaments/storeLocal";
import { getPublicCompetitionIdFromHash } from "./lib/tournaments/publicCompetitionRoute";

// ✅ ROUTES PUBLIQUES STANDALONE
// Le téléphone compagnon X01 est ouvert depuis un QR code.
// Il ne doit jamais être redirigé vers login / account_start / gameSelect :
// il sert uniquement de caméra + calibration + envoi d'impacts à une session déjà créée.
function isX01DevicePublicHash(hash: string): boolean {
  const h = String(hash || "");
  return h === "#/x01-device" || h === "#/x01-device/" || h.startsWith("#/x01-device/");
}

function isClosestCenterDevicePublicHash(hash: string): boolean {
  const h = String(hash || "");
  return h === "#/closest-center-device" || h === "#/closest-center-device/" || h.startsWith("#/closest-center-device/");
}

function isStandalonePublicHash(hash: string): boolean {
  return isX01DevicePublicHash(hash) || isClosestCenterDevicePublicHash(hash) || String(hash || "").startsWith("#/club-shop/") || Boolean(getPublicCompetitionIdFromHash(hash));
}


/**
 * Un navigateur/PWA peut restaurer exactement la dernière URL visitée.
 * Si cette URL est un ancien #/auth/callback?code=... déjà consommé, il ne
 * faut surtout pas relancer exchangeCodeForSession() au démarrage suivant.
 *
 * Un vrai retour OAuth possède encore au moins un contexte actif :
 * pending provider, résultat natif récent ou verifier PKCE Supabase/backup.
 * Sans ce contexte, le callback est irrécupérable et doit être nettoyé.
 */
function scrubStaleOAuthCallbackUrl(): boolean {
  if (typeof window === "undefined") return false;
  const hash = String(window.location.hash || "");
  if (!hash.startsWith("#/auth/callback")) return false;

  let handled = false;
  let hasPayload = false;
  try {
    const query = hash.includes("?") ? hash.split("?")[1] : "";
    const sp = new URLSearchParams(query);
    handled = sp.get("handled") === "1";
    hasPayload = !!(
      sp.get("code") ||
      sp.get("access_token") ||
      sp.get("refresh_token") ||
      sp.get("social") ||
      sp.get("native") ||
      sp.get("error")
    );
  } catch {}

  const hasContext = !handled && hasActiveSocialAuthContext();
  if (hasContext) return false;

  // Même un callback sans payload n'a aucune raison d'être une route de boot.
  // Si le navigateur l'a restauré sans contexte OAuth, on repart normalement.
  if (!handled && !hasPayload && hash === "#/auth/callback") {
    // route callback nue ouverte manuellement : on la considère également stale
  }

  try { consumeSocialAuthCallbackResult(); } catch {}
  clearPendingSocialAuth();
  clearPendingPkceState();

  try {
    window.history.replaceState(
      window.history.state,
      document.title,
      `${window.location.pathname}#/gameSelect`,
    );
  } catch {
    try { window.location.hash = "#/gameSelect"; } catch {}
  }

  console.info("[auth_callback] stale callback removed at startup");
  return true;
}

/**
 * Marque le callback courant comme déjà consommé sans déclencher hashchange.
 * L'écran succès/erreur reste visible dans cette exécution, mais un refresh ou
 * un prochain lancement ne pourra plus retraiter le même code OAuth.
 */
function markOAuthCallbackHandled(result: "success" | "error"): void {
  if (typeof window === "undefined") return;
  const hash = String(window.location.hash || "");
  if (!hash.startsWith("#/auth/callback")) return;
  try {
    window.history.replaceState(
      window.history.state,
      document.title,
      `${window.location.pathname}#/auth/callback?handled=1&result=${result}`,
    );
  } catch {}
}

// ============================================================
// ONLINE V10 — propagation sécurisée du contexte salon
// Objectif: quand un joueur lance un mode depuis Online > Jouer,
// le contexte {lobbyCode, onlineMode, online:true} doit survivre
// aux écrans de configuration puis au vrai gameplay.
// ============================================================
const ONLINE_CONTEXT_TABS = new Set<string>([
  "x01_online_setup",
  "x01",
  "x01_play_v3",
  "cricket",
  "killer_config",
  "killer_play",
  "shanghai",
  "shanghai_play",
  "golf_config",
  "golf_play",
  "warfare_config",
  "warfare_play",
  "battle_royale",
  "battle_royale_play",
  "five_lives_config",
  "five_lives_play",
  "gros_6_config",
  "gros_6_play",
  "scram_config",
  "scram_play",
  "batard_config",
  "batard_play",
  "capital_config",
  "capital_play",
  "departements_config",
  "departements_play",
  "darts_firefighter_config",
  "darts_firefighter_play",
  "spider_config",
  "spider_play",
  "training_clock",
  "babyfoot_config",
  "babyfoot_play",
]);

const ONLINE_GAMEPLAY_TABS = new Set<string>([
  "x01",
  "x01_play_v3",
  "cricket",
  "killer_play",
  "shanghai_play",
  "golf_play",
  "warfare_play",
  "battle_royale_play",
  "five_lives_play",
  "gros_6_play",
  "scram_play",
  "batard_play",
  "capital_play",
  "departements_play",
  "darts_firefighter_play",
  "spider_play",
  "training_clock",
  "babyfoot_play",
]);

function isGameplayRouteName(tabLike: unknown): boolean {
  const routeName = String(tabLike || "").toLowerCase();
  if (!routeName) return false;
  // Most modes follow *_play, but legacy/core gameplay routes do not. Keeping
  // this centralized prevents background stats/preload work from accidentally
  // competing with scoring on those screens.
  if (
    routeName === "x01" ||
    routeName === "cricket" ||
    routeName === "training_clock" ||
    routeName === "x01_device_camera" ||
    routeName === "tournament_match_play"
  ) return true;
  return (
    routeName === "x01_play_v3" ||
    routeName.endsWith("_play") ||
    routeName.endsWith(".play") ||
    routeName.includes("_play_")
  );
}


type ThemePageScope = "full" | "soft" | "off";

function getThemePageScope(tabLike: unknown): ThemePageScope {
  const routeName = String(tabLike || "").toLowerCase();
  if (!routeName) return "full";

  // Surfaces volontairement neutres : authentification, écrans externes,
  // caméra/calibration et sorties spectateur. On évite ici qu'une texture
  // décorative gêne les QR codes, la vidéo ou l'affichage distant.
  if (
    routeName.startsWith("auth_") ||
    routeName === "account_start" ||
    routeName.startsWith("cast_") ||
    routeName.startsWith("viewer_") ||
    routeName === "spectator" ||
    routeName.includes("camera") ||
    routeName.includes("calibration")
  ) return "off";

  // Partie en cours / résultats : on conserve l'identité du thème mais le
  // fond devient plus discret afin de privilégier la lecture du scoring.
  if (
    isGameplayRouteName(routeName) ||
    routeName.endsWith("_end") ||
    routeName.endsWith("_summary") ||
    routeName.includes("summary") ||
    routeName.includes("match_result")
  ) return "soft";

  // Navigation, profils, stats, réglages, menus et configurations :
  // le fond complet du thème est actif.
  return "full";
}


function readOnlineRouteContext(params: any) {
  const lobbyCode = String(params?.lobbyCode || params?.code || params?.lobby?.code || "").trim().toUpperCase();
  const onlineMode = String(params?.onlineMode || params?.mode || params?.lobby?.mode || params?.config?.onlineMode || "").trim();
  const isOnline = !!params?.online || !!params?.onlineV9 || !!params?.onlineV10 || !!lobbyCode;
  if (!isOnline && !lobbyCode) return null;
  return {
    online: true,
    onlineV10: true,
    source: "online",
    lobbyCode: lobbyCode || null,
    lobbyId: params?.lobbyId || params?.lobby?.id || params?.config?.lobbyId || null,
    onlineMode: onlineMode || params?.config?.mode || null,
    mode: onlineMode || params?.mode || params?.config?.mode || null,
    lobby: params?.lobby || null,
  };
}

function mergeOnlineRouteContext(currentParams: any, next: any, params?: any) {
  const nextName = String(next || "");
  const base = params && typeof params === "object" ? { ...params } : params == null ? null : { value: params };
  const ctx = readOnlineRouteContext(base) || readOnlineRouteContext(currentParams);
  if (!ctx || !ONLINE_CONTEXT_TABS.has(nextName)) return base;

  const merged: any = { ...(base || {}), ...ctx };
  if (base?.config && typeof base.config === "object") {
    merged.config = { ...base.config, ...ctx };
  }
  return merged;
}

function enrichOnlineMatchForHistory(match: any, fallbackMode: string, params: any) {
  const ctx = readOnlineRouteContext(params);
  const quickCfg = params?.config && typeof params.config === "object" ? params.config : null;
  const isQuick = params?.quickParty === true || quickCfg?.quickParty === true || String(params?.partyMode || quickCfg?.partyMode || "").toLowerCase() === "quick";
  if (!ctx?.lobbyCode && !isQuick) return match;
  const payload = match?.payload && typeof match.payload === "object" ? { ...match.payload } : {};
  const out: any = {
    ...(match || {}),
    kind: match?.kind || fallbackMode,
    payload: { ...payload },
  };
  if (isQuick) {
    out.quickParty = true;
    out.partyMode = "quick";
    out.profileStatsDeferred = true;
    out.temporaryParticipants = true;
    out.payload.quickParty = true;
    out.payload.partyMode = "quick";
    out.payload.profileStatsDeferred = true;
    out.payload.temporaryParticipants = true;
    if (!out.payload.config && quickCfg) out.payload.config = quickCfg;
  }
  if (ctx?.lobbyCode) {
    out.payload = {
      ...out.payload,
      online: true,
      onlineV10: true,
      source: "online",
      mode: ctx.onlineMode || fallbackMode,
      onlineMode: ctx.onlineMode || fallbackMode,
      lobbyCode: ctx.lobbyCode,
      lobbyId: ctx.lobbyId || null,
    };
  }
  return out;
}


if (import.meta.env.DEV) installHistoryProbe();

// =============================================================
// ✅ START GAME / SPORT (persisted) + runtime switch
// =============================================================

function safeRouteParamsForCrash(input: any) {
  try {
    if (input == null) return null;
    const txt = safeJsonStringify(input, "{}");
    const parsed = safeJsonParse(txt, null);
    if (txt.length <= 1200 && parsed != null) return parsed;
    return { __truncated: true, preview: txt.slice(0, 1200) };
  } catch {
    return { __unserializable: true };
  }
}

const START_GAME_KEY = "dc-start-game";
type StartGameId = "darts" | "petanque" | "pingpong" | "babyfoot" | "molkky" | "dicegame" | "foot" | "running" | "fit" | "tossit" | "bowling" | "axethrowing" | "esports";

// =============================================================
// ✅ SAFE MERGE — profils (évite crash au boot)
// - merge liste existante + liste réhydratée
// - dédoublonnage par id
// - préfère les champs "nouveaux" s’ils sont définis
// =============================================================
function profileAvatarRevision(profile: any): number {
  const pi = ((profile as any)?.privateInfo || {}) as any;
  const raw =
    (profile as any)?.avatarUpdatedAt ??
    (profile as any)?.avatar_updated_at ??
    pi?.avatarUpdatedAt ??
    pi?.avatar_updated_at ??
    0;
  const value = Number(raw || 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function protectNewerProfileAvatars<T extends any>(previousStore: T, candidateStore: T): T {
  if (!previousStore || !candidateStore || typeof previousStore !== "object" || typeof candidateStore !== "object") {
    return candidateStore;
  }

  const previousProfiles: any[] = Array.isArray((previousStore as any)?.profiles) ? (previousStore as any).profiles : [];
  const candidateProfiles: any[] = Array.isArray((candidateStore as any)?.profiles) ? (candidateStore as any).profiles : [];
  if (!previousProfiles.length || !candidateProfiles.length) return candidateStore;

  const previousById = new Map(previousProfiles.map((profile: any) => [String(profile?.id || ""), profile]));
  const avatarKeys = [
    "avatar",
    "avatarUrl",
    "avatar_url",
    "avatarPath",
    "avatarDataUrl",
    "avatarThumbDataUrl",
    "avatarFullDataUrl",
    "avatarCastDataUrl",
    "avatarAssetId",
    "avatarThumbAssetId",
    "avatarFullAssetId",
    "avatarCastAssetId",
  ];

  let changed = false;
  const protectedProfiles = candidateProfiles.map((incoming: any) => {
    const id = String(incoming?.id || "");
    const previous = previousById.get(id);
    if (!previous) return incoming;

    const previousRevision = profileAvatarRevision(previous);
    const incomingRevision = profileAvatarRevision(incoming);
    if (!(previousRevision > 0 && incomingRevision < previousRevision)) return incoming;

    changed = true;
    const next: any = { ...(incoming || {}) };
    for (const key of avatarKeys) {
      if (Object.prototype.hasOwnProperty.call(previous || {}, key)) next[key] = (previous as any)[key];
      else delete next[key];
    }
    next.avatarUpdatedAt = previousRevision;
    next.privateInfo = {
      ...((incoming as any)?.privateInfo || {}),
      ...((previous as any)?.privateInfo || {}),
      avatarUpdatedAt: previousRevision,
    };
    return next;
  });

  return changed ? ({ ...(candidateStore as any), profiles: protectedProfiles } as T) : candidateStore;
}

function mergeProfilesSafe<T extends { id: string }>(base: T[], incoming: T[]) {
  const a = Array.isArray(base) ? base : [];
  const b = Array.isArray(incoming) ? incoming : [];

  const mergeDefined = (prevObj: any, nextObj: any) => {
    const out: Record<string, any> = { ...(prevObj || {}) };
    for (const [k, v] of Object.entries(nextObj || {})) {
      if (v !== undefined) out[k] = v;
    }
    return out;
  };

  const pickField = (prevObj: any, nextObj: any, key: string) =>
    Object.prototype.hasOwnProperty.call(nextObj || {}, key) && (nextObj as any)[key] !== undefined
      ? (nextObj as any)[key]
      : (prevObj as any)?.[key];

  const map = new Map<string, T>();
  for (const p of a) {
    if (p && typeof p.id === "string") map.set(p.id, p);
  }
  for (const p of b) {
    if (!p || typeof p.id !== "string") continue;
    const prev: any = map.get(p.id);
    if (!prev) {
      map.set(p.id, p);
      continue;
    }
    const next: any = p;
    const prevAvatarRevision = Number(prev?.avatarUpdatedAt || 0) || 0;
    const nextAvatarRevision = Number(next?.avatarUpdatedAt || 0) || 0;
    const incomingAvatarIsStale = prevAvatarRevision > 0 && nextAvatarRevision < prevAvatarRevision;
    const pickNewestAvatarField = (key: string) =>
      incomingAvatarIsStale ? prev?.[key] : pickField(prev, next, key);
    map.set(
      p.id,
      {
        ...prev,
        ...next,
        privateInfo: mergeDefined(prev?.privateInfo, next?.privateInfo),
        preferences: mergeDefined(prev?.preferences, next?.preferences),
        // Un snapshot/bridge ancien ne peut jamais faire revenir l'avatar en
        // arrière après que l'utilisateur vient d'enregistrer une nouvelle photo.
        avatarUrl: pickNewestAvatarField("avatarUrl"),
        avatarDataUrl: pickNewestAvatarField("avatarDataUrl"),
        avatarPath: pickNewestAvatarField("avatarPath"),
        avatarUpdatedAt: incomingAvatarIsStale
          ? prevAvatarRevision
          : pickNewestAvatarField("avatarUpdatedAt"),
      } as T
    );
  }

  return Array.from(map.values());
}


// =============================================================
// ✅ ASYNC MEDIA HYDRATION — merge non destructif
// hydrateStoreUserMedia() travaille sur un snapshot capturé avant ses lectures
// IndexedDB/R2. S'il se termine après une modification de profil, il ne doit
// JAMAIS réinjecter ce vieux snapshot dans React. On complète uniquement les
// médias réellement manquants du store vivant ; identité, stats et avatar plus
// récent restent intacts.
// =============================================================
function mergeHydratedMediaFallbacksIntoLiveStore<T extends any>(liveStore: T, hydratedStore: any): T {
  if (!liveStore || typeof liveStore !== "object" || !hydratedStore || typeof hydratedStore !== "object") return liveStore;

  const hasMedia = (obj: any, keys: string[]) => keys.some((key) => {
    const value = obj?.[key];
    return typeof value === "string" && value.trim().length > 0;
  });
  const fillMediaOnly = (live: any, hydrated: any, keys: string[]) => {
    const out = { ...(live || {}) };
    for (const key of keys) {
      const current = out?.[key];
      const fallback = hydrated?.[key];
      const currentMissing = !(typeof current === "string" && current.trim());
      if (currentMissing && typeof fallback === "string" && fallback.trim()) out[key] = fallback;
    }
    return out;
  };
  const mergeById = (liveList: any[], hydratedList: any[], idKeys: string[], mediaKeys: string[]) => {
    const current = Array.isArray(liveList) ? liveList : [];
    const fallback = Array.isArray(hydratedList) ? hydratedList : [];
    const byId = new Map<string, any>();
    for (const row of fallback) {
      const id = idKeys.map((key) => String(row?.[key] || "").trim()).find(Boolean) || "";
      if (id) byId.set(id, row);
    }
    return current.map((row: any) => {
      const id = idKeys.map((key) => String(row?.[key] || "").trim()).find(Boolean) || "";
      const h = id ? byId.get(id) : null;
      if (!h) return row;
      // Un fallback média est autorisé seulement pour compléter une absence.
      // Il ne peut pas remplacer un média déjà présent dans le store vivant.
      if (hasMedia(row, mediaKeys)) return row;
      return fillMediaOnly(row, h, mediaKeys);
    });
  };

  return {
    ...(liveStore as any),
    profiles: mergeById(
      (liveStore as any)?.profiles,
      hydratedStore?.profiles,
      ["id"],
      ["avatarDataUrl", "avatarThumbDataUrl", "avatarFullDataUrl", "avatarCastDataUrl", "avatarUrl", "avatarPath"]
    ),
    bots: mergeById(
      (liveStore as any)?.bots,
      hydratedStore?.bots,
      ["id", "botId"],
      ["avatarDataUrl", "avatarThumbDataUrl", "avatarFullDataUrl", "avatarUrl", "avatar"]
    ),
    dartSets: mergeById(
      (liveStore as any)?.dartSets,
      hydratedStore?.dartSets,
      ["id", "dartSetId"],
      ["mainImageUrl", "thumbImageUrl", "photoDataUrl", "imageDataUrl", "mainImageDataUrl", "thumbDataUrl"]
    ),
    teams: mergeById(
      (liveStore as any)?.teams,
      hydratedStore?.teams,
      ["id", "teamId"],
      ["logoDataUrl", "logoUrl", "coverDataUrl", "coverUrl"]
    ),
  } as T;
}

// =============================================================
// ✅ NEW: Helpers upload avatar Supabase (PROFILES)
// - dataUrl (png base64) -> Blob
// - upload (upsert) dans bucket public "avatars"
// - renvoie publicUrl
// =============================================================
async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  if (!res.ok) throw new Error("Impossible de convertir dataUrl -> Blob");
  return await res.blob();
}

async function uploadAvatarToSupabase(opts: { bucket: string; objectPath: string; pngDataUrl: string }): Promise<{ publicUrl: string }> {
  const blob = await dataUrlToBlob(opts.pngDataUrl);

  const { error: upErr } = await supabase.storage.from(opts.bucket).upload(opts.objectPath, blob, {
    upsert: true,
    contentType: "image/png",
    cacheControl: "3600",
  });
  if (upErr) throw upErr;

  const { data } = supabase.storage.from(opts.bucket).getPublicUrl(opts.objectPath);
  const publicUrl = (data as any)?.publicUrl || "";
  if (!publicUrl) throw new Error("getPublicUrl() a renvoyé une URL vide");
  return { publicUrl };
}

/* --- helpers --- */
function withAvatars(rec: any, profiles: any[]) {
  const get = (arr: any[]) =>
    (arr || []).map((p: any) => {
      const prof = profiles.find((pr) => pr.id === p?.id);
      return {
        id: p?.id,
        name: p?.name ?? prof?.name ?? "",
        avatarDataUrl: p?.avatarDataUrl ?? prof?.avatarDataUrl ?? null,
      };
    });

  const players = rec?.players?.length ? rec.players : rec?.payload?.players || [];
  const filled = get(players);

  return {
    ...rec,
    players: filled,
    payload: { ...(rec?.payload || {}), players: filled },
  };
}

/* ============================================================
   ✅ FIX AVATAR (anti overwrite par undefined)
============================================================ */
function buildChangelogSlides(t: (k: string, d?: string) => string, entries: any[]): any[] {
  const list = Array.isArray(entries) ? entries : [];
  if (!list.length) return [];

  const safeParseDateStr = (s: string) => {
    const x = String(s || "").trim();
    if (!x) return null;
    const d = Date.parse(x);
    return Number.isFinite(d) ? d : null;
  };

  const sorted = [...list].sort((a, b) => {
    const ta = safeParseDateStr(a.date ?? "") ?? 0;
    const tb = safeParseDateStr(b.date ?? "") ?? 0;
    return tb - ta;
  });

  return sorted.slice(0, 3).map((e, idx) => {
    const bullets = Array.isArray(e.bullets) ? e.bullets.filter(Boolean) : [];
    const text =
      bullets.length > 0
        ? bullets.slice(0, 4).map((x) => `• ${x}`).join("\n")
        : t("home.changelog.empty", "Améliorations et correctifs divers.");

    const dateStr = String(e.date ?? "").trim();
    const title = dateStr ? `${t("home.changelog.title", "Patch notes")} — ${dateStr}` : t("home.changelog.title", "Patch notes");

    return {
      id: `changelog-${e.id ?? idx}`,
      kind: "news",
      title,
      text: `${String(e.title ?? "").trim()}\n${text}`.trim(),
      imageKey: "tipNews",
      weight: 9 - idx,
      hot: true,
      forceNew: true,
      version: 1,
    };
  });
}

/* ============================================================
   ✅ NEW: sanitizeStoreForCloud (anti base64 dans snapshot cloud)
============================================================ */
function sanitizeStoreForCloud(s: any) {
  let clone: any;
  try {
    clone = safeJsonParse(safeJsonStringify(s || {}, "{}"), { ...(s || {}) });
  } catch {
    clone = { ...(s || {}) };
  }

  if (Array.isArray(clone.profiles)) {
    clone.profiles = clone.profiles.map((p: any) => {
      const out = { ...(p || {}) };
      delete out.avatarDataUrl;
      delete out.photoDataUrl;
      if (typeof out.avatar === "string" && out.avatar.startsWith("data:")) delete out.avatar;
      if (typeof out.avatarUrl === "string" && out.avatarUrl.startsWith("data:")) delete out.avatarUrl;
      try {
        if (out.privateInfo && typeof out.privateInfo === "object") {
          const pi: any = { ...(out.privateInfo as any) };
          if (pi.password) delete pi.password;
          if (pi.passwordHash) delete pi.passwordHash;
          if (pi.confirmPassword) delete pi.confirmPassword;
          out.privateInfo = pi;
        }
      } catch {}
      return out;
    });
  }

  if (Array.isArray(clone.history)) {
    clone.history = clone.history.map((r: any) => {
      const rr = { ...(r || {}) };
      if (Array.isArray(rr.players)) {
        rr.players = rr.players.map((pl: any) => {
          const pp = { ...(pl || {}) };
          if (typeof (pp as any).avatarDataUrl === "string" && (pp as any).avatarDataUrl.startsWith("data:")) delete (pp as any).avatarDataUrl;
          if (typeof (pp as any).avatarUrl === "string" && (pp as any).avatarUrl.startsWith("data:")) delete (pp as any).avatarUrl;
          return pp;
        });
      }
      if (rr.payload && Array.isArray(rr.payload.players)) {
        rr.payload = { ...(rr.payload || {}) };
        rr.payload.players = rr.payload.players.map((pl: any) => {
          const pp = { ...(pl || {}) };
          if (typeof (pp as any).avatarDataUrl === "string" && (pp as any).avatarDataUrl.startsWith("data:")) delete (pp as any).avatarDataUrl;
          if (typeof (pp as any).avatarUrl === "string" && (pp as any).avatarUrl.startsWith("data:")) delete (pp as any).avatarUrl;
          return pp;
        });
      }
      return rr;
    });
  }

  if (Array.isArray((clone as any).bots)) {
    (clone as any).bots = (clone as any).bots.map((b: any) => {
      const bo = { ...(b || {}) };
      delete bo.avatarDataUrl;
      if (typeof bo.avatar === "string" && bo.avatar.startsWith("data:")) delete bo.avatar;
      if (typeof bo.avatarUrl === "string" && bo.avatarUrl.startsWith("data:")) delete bo.avatarUrl;
      return bo;
    });
  }

  if (Array.isArray((clone as any).dartSets)) {
    (clone as any).dartSets = (clone as any).dartSets.map((ds: any) => {
      const dso = { ...(ds || {}) };
      if (typeof dso.photoDataUrl === "string") delete dso.photoDataUrl;
      if (typeof dso.mainImageUrl === "string" && dso.mainImageUrl.startsWith("data:")) dso.mainImageUrl = "";
      if (typeof dso.thumbImageUrl === "string" && dso.thumbImageUrl.startsWith("data:")) delete dso.thumbImageUrl;
      return dso;
    });
  }

  return clone;
}

/* --------------------------------------------
   ROUTES
-------------------------------------------- */

function mergeStoreIntoCloudSnapshot(snapshot: any, seedOverride?: any) {
  if (!seedOverride) return snapshot;

  const cleanStore = sanitizeStoreForCloud(seedOverride);

  if (!snapshot || typeof snapshot !== "object") {
    return cleanStore;
  }

  // ✅ Snapshot exportAll() v2 : on remplace uniquement la partie store
  // pour conserver bots / dartsets / autres clés localStorage dans le dump complet.
  if ((snapshot as any)._v === 2) {
    const next: any = {
      ...(snapshot as any),
      idb: { ...(((snapshot as any).idb || {}) as Record<string, any>) },
    };

    const keys = Object.keys(next.idb || {});
    const storeKey =
      keys.find((k) => k === "store" || /(^|[:/])store$/.test(String(k))) ||
      "store";

    next.idb[storeKey] = cleanStore;
    return next;
  }

  if ((snapshot as any).store && typeof (snapshot as any).store === "object") {
    return {
      ...(snapshot as any),
      store: cleanStore,
    };
  }

  if ((snapshot as any).idb && typeof (snapshot as any).idb === "object") {
    return {
      ...(snapshot as any),
      idb: {
        ...((snapshot as any).idb || {}),
        store: cleanStore,
      },
    };
  }

  return cleanStore;
}

const AUTH_FIRST_GUIDE_EXCLUDED_TABS = new Set(["organization_public_shop", "public_landing", "auth_callback", "auth_reset", "auth_forgot", "auth_start", "account_start", "auth_v7_login", "auth_v7_signup", "user_guide"]);

type Tab =
  | "organization_public_shop"
  | "public_landing"
  | "account_start"
  | "auth_start"
  | "auth_forgot"
  | "auth_v7_login"
  | "auth_v7_signup"
  | "home"
  | "gameSelect"
  | "games"
  | "agenda"
  | "running_plan"
  | "fit_plan"
  | "esports_rooms"
  | "esports_matches"
  | "esports_tournaments"
  | "esports_profile"
  | "esports_stats"
  | "cast_join"
  | "cast_host"
  | "cast_room"
  | "viewer_host"
  | "viewer_join"
  | "viewer_display"
  | "mode_not_ready"
  | "darts_entry_choice"
  | "wave61_config"
  | "wave61_play"
  // ✅ NEW (OBLIGATOIRE): Tabs Pétanque (snake_case)
  | "petanque_menu"
  | "petanque_config"
  | "petanque_play"
  | "tossit_config"
  | "tossit_play"
  | "tossit_stats"
  // ✅ NEW: Tabs Baby-Foot (LOCAL)
  | "babyfoot_menu"
  | "babyfoot_config"
  | "babyfoot_play"
  | "babyfoot_end"
  | "babyfoot_stats_history"
  | "babyfoot_stats_center"
  // ✅ NEW: Tabs Ping-Pong (LOCAL)
  | "pingpong_menu"
  | "pingpong_config"
  | "pingpong_play"
  | "pingpong_training"
  | "pingpong_stats_history"
  | "pingpong_match_detail"
  // ✅ NEW: Teams Pétanque (CRUD local)
  | "petanque_teams"
  | "petanque_team_edit"
  // ✅ NEW (Option B): Stats Pétanque (routes propres)
  | "petanque_stats_players"
  | "petanque_stats_teams"
  | "petanque_stats_leaderboards"
  | "petanque_stats_matches"
  | "petanque_stats_history"
  | "closest_center_history_detail"
  | "petanque_tournaments"
  | "petanque_tournament_create"
  | "petanque_tournament_view"
  | "petanque_tournament_match_score"
  // (legacy / existing)
  | "petanque.menu"
  | "petanque.config"
  | "petanque.play"
  | "tournaments"
  | "tournament_create"
  | "tournament_list"
  | "tournament_compose_teams"
  | "tournament_view"
  | "tournament_match_play"
  | "tournament_roadmap"
  | "profiles"
  | "profiles_bots"
  | "friends"
  | "online"
  | "messages"
  | "live"
  | "spectator"
  | "settings"
  | "user_guide"
  | "organizations"
  | "organization_home"
  | "organization_calendar"
  | "organization_members"
  | "organization_teams"
  | "organization_competitions"
  | "organization_stats"
  | "organization_communication"
  | "organization_federations"
  | "organization_venue"
  | "organization_venue_scan"
  | "organization_venue_board"
  | "organization_admin"
  | "organization_more"
  | "stats"
  | "statsHub"
  | "perfect_segments"
  | "challenge_perfect_segments"
  | "training_perfect_segments"
  | "stats_online"
  | "cricket_stats"
  | "cricket_match_detail"
  | "statsDetail"
  | "x01_records"
  | "stats_leaderboards"
  | "x01setup"
  | "x01_online_setup"
  | "x01"
  | "x01_end"
  | "cricket"
  | "killer"
  | "killer_config"
  | "killer_play"
  | "killer_summary"
  | "five_lives_config"
  | "five_lives_play"
  | "gros_6_config"
  | "gros_6_play"
  | "shanghai"
  | "shanghai_play"
  | "warfare_config"
  | "warfare_play"
  | "battle_royale"
  | "battle_royale_play"
  | "kids"
  | "training"
  | "training_x01"
  | "training_x01_play"
  | "training_stats"
  | "training_clock"
  | "training_mode"
  | "avatar"
  | "x01_config_v3"
  | "x01_play_v3"
  | "camera_scoring_setup"
  | "camera_scoring_calibration"
  | "challenge_config"
  | "challenge_play"
  | "challenge_leaderboard"
  | "molkky_play"
  | "x01_device_camera"
  | "closest_center_device_camera"
  | "sync_center"
  | "auth_callback"
  | "darts_mode_config"
  | "darts_mode_play"
  | "darts_mode_summary"
  // ✅ NEW: Darts modes dedicated tabs (Config + Play)
  | "halve_it_config"
  | "halve_it_play"
  | "count_up_config"
  | "count_up_play"
  | "prisoner_config"
  | "prisoner_play"
  | "super_bull_config"
  | "super_bull_play"
  | "shooter_config"
  | "shooter_play"
  | "darts_racer_config"
  | "darts_racer_play"
  | "top_10_config"
  | "top_10_play"
  | "tic_tac_toe_config"
  | "tic_tac_toe_play"
  | "knockout_config"
  | "knockout_play"
  | "bobs_27_config"
  | "bobs_27_play"
  | "bowling_config"
  | "bowling_play"
  | "axe_local_play"
  | "axe_local_history"
  | "axe_local_stats"
  | "bowling_tenpin_play"
  | "bowling_tenpin_history"
  | "bowling_tenpin_stats"
  | "bowling_tenpin_detail"
  | "scram_config"
  | "scram_play"
  | "golf_config"
  | "golf_play"
  | "baseball_config"
  | "baseball_play"
  | "attrape_moi_config"
  | "attrape_moi_play"
  | "president_config"
  | "kilo_de_merde_config"
  | "kilo_de_merde_play"
  | "president_play"
  | "game_170_config"
  | "game_170_play"
  | "foot_menu"
  | "foot_config"
  | "foot_play"
  | "football_config"
  | "football_play"
  | "batard_config"
  | "batard_play"
  | "fun_gages_config"
  | "fun_gages_play"
  | "capital_config"
  | "capital_play"
  | "loterie_config"
  | "loterie_play"
  | "jdc_config"
  | "jdc_play"
  | "happy_mille_config"
  | "happy_mille_play"
  | "rugby_config"
  | "rugby_play"
  | "departements_config"
  | "departements_play"
  | "darts_firefighter_config"
  | "darts_firefighter_play"
  | "spider_config"
  | "spider_play"
  | "darts_poker_config"
  | "darts_poker_play"
  | "cargo_config"
  | "cargo_play"
  | "ocean_control_config"
  | "ocean_control_play"
  | "castle_config"
  | "castle_play"
  | "gotcha_config"
  | "gotcha_play"
  | "hare_hounds_config"
  | "hare_hounds_play"
  | "pendu_config"
  | "pendu_play"
  | "menteur_config"
  | "menteur_play"
  | "crados_config"
  | "crados_play"
  | "bss_king_config"
  | "bss_king_play"
  | "fifty_one_by_five_config"
  | "fifty_one_by_five_play"
  | "looper_config"
  | "looper_play"
  | "call_three_config"
  | "call_three_play"
  | "steeplechase_config"
  | "steeplechase_play"
  | "ptit_hun_config"
  | "ptit_hun_play"
  | "closest_center_config"
  | "closest_center_play"
  | "enculette_config"
  | "enculette_play"
  | "auth_reset";

// OFFLINE-FIRST WAVE 2 — seules ces routes exigent réellement le cloud.
// Tout le reste de l’application (jeux, profils locaux, historique, stats,
// training, tournois locaux, réglages, etc.) reste accessible sans session.
const ONLINE_ONLY_TABS = new Set<string>([
  "friends",
  "online",
  "online_clubs",
  "messages",
  "spectator",
  "organizations",
  "organization_home",
  "organization_more",
  "organization_calendar",
  "organization_members",
  "organization_teams",
  "organization_competitions",
  "organization_stats",
  "organization_communication",
  "organization_federations",
  "organization_venue",
  "organization_venue_scan",
  "organization_venue_board",
  "organization_admin",
  "stats_online",
  "x01_online_setup",
  "esports_rooms",
  "esports_matches",
  "esports_tournaments",
  "esports_profile",
  "esports_stats",
]);

function isOnlineOnlyTab(tab: any): boolean {
  return ONLINE_ONLY_TABS.has(String(tab || ""));
}

const THEME_PREVIEW_TAB_PARAM = "dcThemePreviewTab";
const THEME_PREVIEW_ALLOWED_TABS: Tab[] = ["home", "games", "profiles", "stats", "online"];

function readThemePreviewConfig(): { enabled: boolean; tab: Tab } {
  if (typeof window === "undefined") return { enabled: false, tab: "home" };
  try {
    const params = new URLSearchParams(window.location.search || "");
    const enabled = params.get("dcThemePreview") === "1";
    const rawTab = String(params.get(THEME_PREVIEW_TAB_PARAM) || "home") as Tab;
    const tab = THEME_PREVIEW_ALLOWED_TABS.includes(rawTab) ? rawTab : "home";
    return { enabled, tab };
  } catch {
    return { enabled: false, tab: "home" };
  }
}

/* redirect TrainingStats → StatsHub */
function RedirectToStatsTraining({ go }: { go: (tab: Tab, params?: any) => void }) {
  React.useEffect(() => {
    go("statsHub", { tab: "training" });
  }, [go]);
  return null;
}

/* --------------------------------------------
   ✅ NEW: AUTH CALLBACK (PROD)
-------------------------------------------- */
function AuthCallbackRoute({ go }: { go: (t: Tab, p?: any) => void }) {
  const [msg, setMsg] = React.useState("Préparation de la connexion…");
  const [detail, setDetail] = React.useState("Sécurisation du retour OAuth");
  const [progress, setProgress] = React.useState(4);
  const [targetProgress, setTargetProgress] = React.useState(8);
  const [phase, setPhase] = React.useState<"working" | "success" | "error">("working");
  const [providerLabel, setProviderLabel] = React.useState("Compte MULTISPORTS");
  const exchangeStartedRef = React.useRef(false);
  // La navigation de l'App est recréée à chaque render. Le callback OAuth ne doit
  // jamais dépendre de son identité, sinon le passage SIGNED_IN / success déclenche
  // le cleanup avant la redirection finale vers GameSelect.
  const goRef = React.useRef(go);
  React.useEffect(() => {
    goRef.current = go;
  }, [go]);

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setProgress((current) => {
        if (current >= targetProgress) return current;
        return Math.min(targetProgress, current + Math.max(1, Math.ceil((targetProgress - current) / 7)));
      });
    }, getRuntimePlatform() === "android" ? 220 : 110);
    return () => window.clearInterval(timer);
  }, [targetProgress]);

  React.useEffect(() => {
    if (exchangeStartedRef.current) return;
    exchangeStartedRef.current = true;
    let alive = true;
    let timedOut = false;
    let unsubscribe: (() => void) | null = null;

    const pendingAtStart = getPendingSocialAuth();
    const initialProvider = pendingAtStart?.provider as keyof typeof SOCIAL_AUTH_LABELS | undefined;
    if (initialProvider && SOCIAL_AUTH_LABELS[initialProvider]) {
      setProviderLabel(SOCIAL_AUTH_LABELS[initialProvider]);
    }

    const fail = (message: string, extra?: string) => {
      if (!alive || timedOut) return;
      markOAuthCallbackHandled("error");
      setPhase("error");
      setTargetProgress(100);
      setMsg(message);
      setDetail(extra || "La session n'a pas été créée. Tu peux réessayer immédiatement.");
    };

    async function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
      let timer = 0;
      try {
        return await Promise.race([
          promise,
          new Promise<T>((_, reject) => {
            timer = window.setTimeout(() => reject(new Error(message)), ms);
          }),
        ]);
      } finally {
        if (timer) window.clearTimeout(timer);
      }
    }

    const hardStopTimer = window.setTimeout(() => {
      if (!alive) return;
      timedOut = true;
      clearPendingSocialAuth();
      clearPendingPkceState();
      resumeSupabaseAuthRuntime();
      markOAuthCallbackHandled("error");
      setPhase("error");
      setProgress(100);
      setTargetProgress(100);
      setMsg("La connexion a dépassé le délai autorisé.");
      setDetail("Arrêt automatique après 11 secondes : aucun écran OAuth ne doit rester bloqué plusieurs minutes.");
    }, 11_000);

    const finishSocialLanding = async (session: any) => {
      if (!alive || timedOut) return true;
      const uid = String(session?.user?.id || "").trim();
      const pending = getPendingSocialAuth();
      const callbackResult = consumeSocialAuthCallbackResult();
      const provider = (callbackResult?.provider || pending?.provider || "") as keyof typeof SOCIAL_AUTH_LABELS;
      const socialFlow = !!provider || /(?:\?|&)social=1(?:&|$)/.test(String(window.location.hash || ""));

      if (provider && SOCIAL_AUTH_LABELS[provider]) setProviderLabel(SOCIAL_AUTH_LABELS[provider]);

      if (callbackResult && !callbackResult.ok) {
        clearPendingSocialAuth();
        fail(callbackResult.message || "La connexion sociale a échoué.");
        return true;
      }

      if (!socialFlow || !uid) return false;

      setTargetProgress(88);
      setMsg("Session validée");
      setDetail("Ouverture de ton espace MULTISPORTS…");

      clearPendingSocialAuth();
      try {
        (window as any).__dc_primary_auth_user_id = uid;
        setStorageUser(uid);
        localStorage.setItem("dc_user_id", uid);
      } catch {}

      // IMPORTANT : aucune restauration NAS/R2/sauvegarde ne bloque cette page.
      // L'utilisateur entre dans l'app dès que Supabase confirme sa session.
      markOAuthCallbackHandled("success");
      setPhase("success");
      setProgress(100);
      setTargetProgress(100);
      setMsg("Connexion réussie");
      setDetail("Bienvenue dans MULTISPORTS SCORING");
      await new Promise((resolve) => window.setTimeout(resolve, getRuntimePlatform() === "android" ? 40 : 160));
      if (alive && !timedOut) goRef.current("gameSelect");
      return true;
    };

    (async () => {
      try {
        setTargetProgress(18);
        setMsg("Retour sécurisé reçu");
        setDetail("Lecture de la réponse du fournisseur…");

        // Erreur OAuth web (refus utilisateur, provider mal configuré, etc.).
        try {
          const hash = String(window.location.hash || "");
          const query = hash.includes("?") ? hash.split("?")[1] : "";
          const sp = new URLSearchParams(query);
          const oauthError = sp.get("error_description") || sp.get("error");
          if (oauthError && (getPendingSocialAuth() || sp.get("social") === "1")) {
            clearPendingSocialAuth();
            fail(decodeURIComponent(oauthError), "Le fournisseur a refusé ou interrompu la connexion.");
            return;
          }
        } catch {}

        // Le callback est l'UNIQUE consommateur du code PKCE.
        // Contrairement à l'ancienne version, chaque appel potentiellement réseau
        // possède son propre timeout : aucun await ne peut figer cet écran.
        let sessionFromExchange: any = null;
        try {
          const href = String(window.location.href || "");
          const u = new URL(href);
          const fromSearch = u.searchParams.get("code");
          const fromHashQuery = (() => {
            const h = String(u.hash || "");
            const q = h.includes("?") ? h.split("?")[1] : "";
            return q ? new URLSearchParams(q).get("code") : null;
          })();
          const code = fromSearch || fromHashQuery;

          if (code) {
            setTargetProgress(42);
            setMsg("Validation de l'autorisation");
            setDetail("Échange sécurisé avec Supabase…");
            restorePendingPkceVerifierIfNeeded();
            const exchange: any = await withTimeout(
              supabase.auth.exchangeCodeForSession(code),
              7_500,
              "Le serveur d'authentification n'a pas répondu assez vite.",
            );
            if (exchange?.error) throw exchange.error;
            sessionFromExchange = exchange?.data?.session || null;
            clearPendingPkceBackup();
            resumeSupabaseAuthRuntime();
            setTargetProgress(72);
          } else {
            const h = String(u.hash || "").replace(/^#/, "");
            const qs = h.includes("?") ? h.split("?")[1] : h;
            const sp = new URLSearchParams(qs);
            const access_token = sp.get("access_token");
            const refresh_token = sp.get("refresh_token");
            if (access_token && refresh_token) {
              setTargetProgress(45);
              setMsg("Création de la session");
              setDetail("Finalisation de l'identité MULTISPORTS…");
              const sessionResult: any = await withTimeout(
                supabase.auth.setSession({ access_token, refresh_token }),
                5_000,
                "La création de session a dépassé le délai autorisé.",
              );
              if (sessionResult?.error) throw sessionResult.error;
              sessionFromExchange = sessionResult?.data?.session || null;
              resumeSupabaseAuthRuntime();
              setTargetProgress(72);
            }
          }
        } catch (e: any) {
          console.warn("[auth_callback] session parse/exchange failed", e);
          clearPendingPkceState();
          resumeSupabaseAuthRuntime();
          clearPendingSocialAuth();
          try { await Promise.race([supabase.auth.signOut({ scope: "local" }), new Promise((r) => setTimeout(r, 900))]); } catch {}
          fail(
            "La connexion sociale n'a pas pu être finalisée.",
            String(e?.message || e || "Réessaie depuis l'écran de connexion."),
          );
          return;
        }
        if (!alive || timedOut) return;

        const earlyCallbackResult = peekSocialAuthCallbackResult();
        if (earlyCallbackResult && !earlyCallbackResult.ok) {
          consumeSocialAuthCallbackResult();
          clearPendingSocialAuth();
          fail(earlyCallbackResult.message || "La connexion sociale a échoué.");
          return;
        }

        // Chemin rapide : exchangeCodeForSession/setSession fournit déjà la session.
        // On évite donc un second aller-retour getSession() inutile.
        if (sessionFromExchange) {
          setTargetProgress(82);
          setMsg("Compte identifié");
          setDetail("Préparation de l'application…");
          if (await finishSocialLanding(sessionFromExchange)) return;
          try { window.location.hash = "#/online"; } catch {}
          goRef.current("online");
          return;
        }

        // Cas natif/callback déjà échangé : lecture locale de session, bornée à 2,5 s.
        setTargetProgress(74);
        setMsg("Vérification de la session");
        setDetail("Dernière vérification locale…");
        const sessionRead: any = await withTimeout(
          supabase.auth.getSession(),
          2_500,
          "La session n'a pas pu être relue dans le délai attendu.",
        );
        if (!alive || timedOut) return;

        if (sessionRead?.error) {
          console.error("[auth_callback] getSession error:", sessionRead.error);
          fail("Erreur de connexion.", sessionRead.error?.message || "Réessaie depuis l'écran de connexion.");
          return;
        }

        if (sessionRead?.data?.session) {
          if (await finishSocialLanding(sessionRead.data.session)) return;
          try { window.location.hash = "#/online"; } catch {}
          goRef.current("online");
          return;
        }

        // Une très courte fenêtre laisse onAuthStateChange livrer une session déjà
        // en cours d'écriture, mais cette attente est elle aussi strictement bornée.
        const sessionFromEvent = await withTimeout<any>(
          new Promise((resolve) => {
            const { data: sub } = supabase.auth.onAuthStateChange((_evt, session) => {
              if (!session) return;
              try { sub.subscription.unsubscribe(); } catch {}
              resolve(session);
            });
            unsubscribe = () => sub.subscription.unsubscribe();
          }),
          1_800,
          "Aucune session n'a été reçue après le retour OAuth.",
        ).catch(() => null);

        if (sessionFromEvent) {
          if (await finishSocialLanding(sessionFromEvent)) return;
          try { window.location.hash = "#/online"; } catch {}
          goRef.current("online");
          return;
        }

        fail("La session n'a pas été créée.", "Réessaie la connexion : l'attente a été interrompue automatiquement.");
      } catch (e: any) {
        console.error("[auth_callback] fatal:", e);
        fail("Erreur de connexion.", String(e?.message || e || "Réessaie depuis l'écran de connexion."));
      }
    })();

    return () => {
      alive = false;
      window.clearTimeout(hardStopTimer);
      try { unsubscribe?.(); } catch {}
    };
  }, []);

  const isError = phase === "error";
  const isSuccess = phase === "success";
  const accent = isError ? "#ff5d67" : isSuccess ? "#48f2a5" : "#ffd34f";

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "22px 16px",
        color: "#f6f8fb",
        background:
          "radial-gradient(circle at 50% 12%, rgba(0,214,255,.14), transparent 34%), radial-gradient(circle at 18% 82%, rgba(255,209,67,.10), transparent 32%), #030609",
      }}
    >
      <div
        style={{
          width: "min(470px, 94vw)",
          borderRadius: 28,
          border: "1px solid rgba(89,222,255,.20)",
          background: "linear-gradient(180deg, rgba(8,17,25,.96), rgba(2,7,11,.98))",
          boxShadow: "0 26px 70px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.04)",
          overflow: "hidden",
        }}
      >
        <div style={{ height: 3, background: "linear-gradient(90deg,#4df3ff,#ffd34f,#ff4bda)" }} />
        <div style={{ padding: "28px 26px 26px" }}>
          <div style={{ display: "grid", placeItems: "center", marginBottom: 18 }}>
            <div
              style={{
                width: 108,
                height: 108,
                borderRadius: 27,
                display: "grid",
                placeItems: "center",
                background: "rgba(0,0,0,.55)",
                border: `1px solid ${accent}55`,
                boxShadow: `0 0 34px ${accent}22`,
              }}
            >
              <img
                src="/app-512.png"
                alt="MULTISPORTS SCORING"
                style={{ width: 88, height: 88, objectFit: "contain", borderRadius: 18 }}
              />
            </div>
          </div>

          <div style={{ textAlign: "center", marginBottom: 22 }}>
            <div style={{ fontSize: 11, letterSpacing: 2.4, fontWeight: 900, color: "#ffd34f", marginBottom: 7 }}>
              MULTISPORTS SCORING
            </div>
            <h2 style={{ margin: 0, fontSize: 28, lineHeight: 1.08, fontWeight: 950 }}>
              {isError ? "Connexion interrompue" : isSuccess ? "Connexion réussie" : "Connexion sécurisée"}
            </h2>
            <div style={{ marginTop: 9, fontSize: 14, color: "#9fb1c1" }}>{providerLabel}</div>
          </div>

          <div
            style={{
              padding: "17px 17px 16px",
              borderRadius: 18,
              background: "rgba(255,255,255,.035)",
              border: "1px solid rgba(255,255,255,.07)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", marginBottom: 10 }}>
              <strong style={{ fontSize: 14 }}>{msg}</strong>
              <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 15, fontWeight: 950, color: accent }}>
                {Math.round(progress)}%
              </span>
            </div>
            <div style={{ height: 10, borderRadius: 999, overflow: "hidden", background: "rgba(255,255,255,.08)" }}>
              <div
                style={{
                  width: `${Math.max(4, Math.min(100, progress))}%`,
                  height: "100%",
                  borderRadius: 999,
                  background: isError
                    ? "linear-gradient(90deg,#ff765f,#ff3f72)"
                    : "linear-gradient(90deg,#3fe9ff,#ffd34f,#ff4bd6)",
                  boxShadow: `0 0 14px ${accent}66`,
                  transition: "width 80ms linear",
                }}
              />
            </div>
            <div style={{ minHeight: 38, marginTop: 12, fontSize: 12.5, lineHeight: 1.45, color: isError ? "#ffb4b9" : "#9db0bf" }}>
              {detail}
            </div>
          </div>

          {!isError && !isSuccess && (
            <div style={{ marginTop: 16, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, color: "#7f94a5", fontSize: 12 }}>
              <span style={{ width: 7, height: 7, borderRadius: 999, background: "#ffd34f", boxShadow: "0 0 10px #ffd34f" }} />
              Temps maximum de finalisation : 11 secondes
            </div>
          )}

          {isError && (
            <div style={{ display: "grid", gap: 10, marginTop: 18 }}>
              <button
                onClick={() => go("auth_v7_login")}
                style={{
                  minHeight: 48,
                  border: 0,
                  borderRadius: 14,
                  fontWeight: 900,
                  background: "linear-gradient(180deg,#ffd851,#ffb900)",
                  color: "#111",
                  cursor: "pointer",
                }}
              >
                Réessayer la connexion
              </button>
              <button
                onClick={() => go("profiles", { view: "me", autoCreate: true })}
                style={{
                  minHeight: 42,
                  borderRadius: 14,
                  border: "1px solid rgba(255,255,255,.12)",
                  background: "rgba(255,255,255,.035)",
                  color: "#dbe5ec",
                  cursor: "pointer",
                }}
              >
                Retour
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------
   ✅ NEW: FORGOT PASSWORD (REQUEST EMAIL)
-------------------------------------------- */
function AuthForgotRoute({ go }: { go: (t: Tab, p?: any) => void }) {
  const [email, setEmail] = React.useState("");
  const [status, setStatus] = React.useState<string>("");

  async function submit() {
    setStatus("");
    const e = email.trim();
    if (!e || !e.includes("@")) return setStatus("Entre une adresse email valide.");

    try {
      const redirectTo = `${window.location.origin}/#/auth/reset`;
      const { error } = await supabase.auth.resetPasswordForEmail(e, { redirectTo });
      if (error) {
        console.error("[auth_forgot] resetPasswordForEmail error:", error);
        setStatus("Erreur : " + error.message);
        return;
      }
      setStatus("Email envoyé ✅ Ouvre le DERNIER email reçu pour réinitialiser.");
    } catch (err: any) {
      console.error("[auth_forgot] fatal:", err);
      setStatus("Erreur : " + (err?.message || "inconnue"));
    }
  }

  return (
    <div style={{ padding: 16 }}>
      <button onClick={() => go("account_start")}>← Retour</button>
      <h2 style={{ marginTop: 10 }}>Mot de passe oublié</h2>
      <p style={{ opacity: 0.85 }}>Entre ton email, on t’envoie un lien de réinitialisation.</p>

      <div style={{ display: "grid", gap: 10, maxWidth: 420, marginTop: 10 }}>
        <input
          type="email"
          placeholder="Adresse email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{
            padding: 10,
            borderRadius: 10,
            border: "1px solid rgba(255,255,255,.12)",
            background: "rgba(20,20,20,.5)",
            color: "#fff",
          }}
        />

        <button
          onClick={submit}
          style={{
            borderRadius: 999,
            padding: "10px 12px",
            border: "none",
            fontWeight: 900,
            background: "linear-gradient(180deg,#ffc63a,#ffaf00)",
            color: "#1b1508",
            cursor: "pointer",
          }}
        >
          Envoyer le lien
        </button>

        {status ? <div style={{ opacity: 0.9 }}>{status}</div> : null}
      </div>
    </div>
  );
}

/* --------------------------------------------
   ✅ NEW: RESET PASSWORD (PROD)
-------------------------------------------- */
function AuthResetRoute({ go }: { go: (t: Tab, p?: any) => void }) {
  const [pw, setPw] = React.useState("");
  const [pw2, setPw2] = React.useState("");
  const [status, setStatus] = React.useState<string>("");
  // ✅ NEW: if user lands here from email link, exchange PKCE code / set implicit tokens
    // ✅ NEW: if user lands here from email link, establish a valid Supabase session
  // Supports multiple Supabase email URL shapes (hash-router + implicit tokens + PKCE code).
  React.useEffect(() => {
    (async () => {
      try {
        const href = String(window.location.href || "");
        const u = new URL(href);

        // Some providers / routers produce double-hash URLs:
        //   https://site/#access_token=...&refresh_token=...#/auth/reset
        // Keep only the left part (params) for parsing.
        const rawHash = String(u.hash || "").replace(/^#/, "");
        const hashLeft = rawHash.includes("#/") ? rawHash.split("#/")[0] : rawHash;

        // 1) PKCE code can appear in:
        //   - ?code=... (search)
        //   - #/auth/reset?code=... (hash query)
        //   - .../#/code=<uuid>/auth/reset (path-ish, rare)
        const fromSearch = u.searchParams.get("code");
        const fromHashQuery = (() => {
          const h = String(u.hash || "");
          const q = h.includes("?") ? h.split("?")[1] : "";
          return q ? new URLSearchParams(q).get("code") : null;
        })();
        const fromAny = (() => {
          const m = href.match(/code=([0-9a-fA-F-]{36})/);
          return m ? m[1] : null;
        })();

        const code = fromSearch || fromHashQuery || fromAny;

        // 2) Implicit tokens live in the hash fragment (access_token/refresh_token)
        const sp = new URLSearchParams(hashLeft.includes("?") ? hashLeft.split("?")[1] : hashLeft);
        const access_token = sp.get("access_token");
        const refresh_token = sp.get("refresh_token");

        if (access_token && refresh_token) {
          await supabase.auth.setSession({ access_token, refresh_token });
          return;
        }

        if (code) {
          // PKCE: requires the code_verifier stored in localStorage in the same browser context.
          await supabase.auth.exchangeCodeForSession(code);
          return;
        }

        // If we reach here, the URL does not contain usable auth payload.
        // The user cannot reset password from this page without the email link.
        console.warn("[auth_reset] No code or tokens found in URL.");
      } catch (e) {
        console.warn("[auth_reset] session parse/exchange failed", e);
      }
    })();
  }, []);



  async function submit() {
    setStatus("");
    if (!pw || pw.length < 6) return setStatus("Mot de passe trop court (min 6).");
    if (pw !== pw2) return setStatus("Les mots de passe ne correspondent pas.");

    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) {
      console.error("[auth_reset] updateUser error:", error);
      setStatus("Erreur : " + error.message);
      return;
    }

    setStatus("Mot de passe mis à jour ✅");
    try {
      window.location.hash = "#/online";
    } catch {}
    go("online");
  }

  return (
    <div style={{ padding: 16 }}>
      <button onClick={() => go("profiles", { view: "me", autoCreate: true })}>← Retour</button>

      <h2 style={{ marginTop: 10 }}>Réinitialiser le mot de passe</h2>

      <div style={{ display: "grid", gap: 10, maxWidth: 420, marginTop: 10 }}>
        <input
          type="password"
          placeholder="Nouveau mot de passe"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          style={{
            padding: 10,
            borderRadius: 10,
            border: "1px solid rgba(255,255,255,.12)",
            background: "rgba(20,20,20,.5)",
            color: "#fff",
          }}
        />
        <input
          type="password"
          placeholder="Confirmer le mot de passe"
          value={pw2}
          onChange={(e) => setPw2(e.target.value)}
          style={{
            padding: 10,
            borderRadius: 10,
            border: "1px solid rgba(255,255,255,.12)",
            background: "rgba(20,20,20,.5)",
            color: "#fff",
          }}
        />

        <button
          onClick={submit}
          style={{
            borderRadius: 12,
            padding: "10px 12px",
            border: "none",
            fontWeight: 900,
            background: "linear-gradient(180deg,#ffc63a,#ffaf00)",
            color: "#1b1508",
            cursor: "pointer",
          }}
        >
          Valider
        </button>

        {status ? <div style={{ opacity: 0.9 }}>{status}</div> : null}
      </div>
    </div>
  );
}

function StatsDetailRoute({ store, go, params }: any) {
  const [rec, setRec] = React.useState<any>(() => {
    if (params?.rec) {
      return withAvatars(params.rec, safeArray(store?.profiles));
    }
    const fromMem = filterValidHistory(safeArray(store?.history)).find((r: any) => r.id === params?.matchId);
    return fromMem ? withAvatars(fromMem, safeArray(store?.profiles)) : null;
  });

  const matchId: string | undefined = params?.matchId ?? params?.rec?.id;

  React.useEffect(() => {
    let alive = true;
    (async () => {
      if (!matchId) return;
      try {
        const byId = await (History as any)?.get?.(matchId);
        if (alive && byId) setRec(withAvatars(byId, safeArray(store?.profiles)));
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, [matchId, store.profiles]);

  if (params?.showEnd && rec) {
    return (
      <X01End
        store={store}
        go={go}
        params={{
          matchId: rec.id,
          resumeId: rec.resumeId ?? rec.payload?.resumeId,
          showEnd: true,
        }}
      />
    );
  }

  if (!matchId && !rec) {
    return (
      <div style={{ padding: 16 }}>
        <button onClick={() => go("statsHub", { tab: "history" })}>← Retour</button>
        {"Aucune donnée"}
      </div>
    );
  }

  return (
    <StatsDetail
      store={store}
      matchId={matchId || rec?.id}
      initialRecord={rec ?? null}
      go={go}
    />
  );
}

/* --------------------------------------------
   STORE INITIAL
-------------------------------------------- */
const initialStore: Store = {
  profiles: [],
  activeProfileId: null,
  friends: [],
  selfStatus: "online" as any,
  settings: {
    defaultX01: 501,
    doubleOut: true,
    randomOrder: false,
    lang: "fr",
    ttsOnThird: false,
    neonTheme: true,
  } as any,
  history: [],
  dartSets: getAllDartSets(),
} as any;

/* --------------------------------------------
   Préférences X01 par profil actif
-------------------------------------------- */
function getActiveProfileX01Prefs(store: Store) {
  const profiles = store.profiles ?? [];
  const active = profiles.find((p) => p.id === store.activeProfileId) ?? null;
  const settingsStart = (store.settings.defaultX01 as 301 | 501 | 701 | 901) || 501;
  const settingsDoubleOut = store.settings.doubleOut ?? true;

  if (!active) {
    return {
      start: settingsStart,
      doubleOut: settingsDoubleOut,
    };
  }

  const prefs = {
    ...(((active as any).preferences || {}) as Record<string, any>),
    ...(((active as any).privateInfo || {}) as Record<string, any>),
  };

  const allowed: (301 | 501 | 701 | 901)[] = [301, 501, 701, 901];
  const startRaw = Number(
    prefs.favX01 ?? prefs.prefX01StartScore ?? prefs.defaultX01 ?? prefs.startScore ?? settingsStart
  );
  const start = allowed.includes(startRaw as any) ? (startRaw as 301 | 501 | 701 | 901) : settingsStart;

  const doubleOutRaw = prefs.favDoubleOut ?? prefs.doubleOut ?? prefs.outMode;
  let doubleOut = settingsDoubleOut;
  if (typeof doubleOutRaw === "boolean") {
    doubleOut = doubleOutRaw;
  } else if (typeof doubleOutRaw === "number") {
    doubleOut = doubleOutRaw !== 0;
  } else if (typeof doubleOutRaw === "string" && doubleOutRaw.trim()) {
    const raw = doubleOutRaw.trim().toLowerCase();
    if (["false", "0", "off", "no", "non", "simple", "simple-out", "single", "single-out"].includes(raw)) doubleOut = false;
    else if (["true", "1", "on", "yes", "oui", "double", "double-out"].includes(raw)) doubleOut = true;
  }

  return { start, doubleOut };
}

function getX01DefaultStart(store: Store): 301 | 501 | 701 | 901 {
  return getActiveProfileX01Prefs(store).start;
}

function getX01DefaultDoubleOut(store: Store): boolean {
  return getActiveProfileX01Prefs(store).doubleOut;
}

/* BOTS LS */
const LS_BOTS_KEY = "dc_bots_v1";
/* ONLINE mirror LS (comme FriendsPage / StatsOnline) */
const LS_ONLINE_MATCHES_KEY = "dc_online_matches_v1";

type BotLS = {
  id: string;
  name: string;
  avatarSeed?: string;
  avatarDataUrl?: string | null;
  [k: string]: any;
};

function loadBotsLS(): BotLS[] {
  try {
    return (loadStoredBots() as any[]) as BotLS[];
  } catch {
    return [];
  }
}

function saveBotsLS(list: BotLS[]) {
  try {
    return !!saveStoredBots(Array.isArray(list) ? list : []);
  } catch {
    return false;
  }
}

/* Service Worker banner */
function useServiceWorkerUpdate() {
  const [waitingWorker, setWaitingWorker] = React.useState<ServiceWorker | null>(null);
  const [showPrompt, setShowPrompt] = React.useState(false);

  React.useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker.addEventListener("controllerchange", () => {
      window.location.reload();
    });

    navigator.serviceWorker.ready.then((registration) => {
      registration.addEventListener("updatefound", () => {
        const newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener("statechange", () => {
          if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
            setWaitingWorker(newWorker);
            setShowPrompt(true);
          }
        });
      });
    });
  }, []);

  function updateNow() {
    waitingWorker?.postMessage({ type: "SKIP_WAITING" });
    setShowPrompt(false);
  }

  return { showPrompt, updateNow, dismiss: () => setShowPrompt(false) };
}

function SWUpdateBanner() {
  const { showPrompt, updateNow, dismiss } = useServiceWorkerUpdate();
  if (!showPrompt) return null;
  return (
    <div
      style={{
        position: "fixed",
        bottom: 16,
        left: "50%",
        transform: "translateX(-50%)",
        background: "rgba(20,20,20,.9)",
        color: "#fff",
        padding: "10px 20px",
        borderRadius: 12,
        boxShadow: "0 0 15px rgba(0,0,0,.4)",
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        gap: 10,
      }}
    >
      <span>🔄 Nouvelle version disponible</span>
      <button
        onClick={updateNow}
        style={{
          background: "linear-gradient(180deg,#ffc63a,#ffaf00)",
          color: "#000",
          border: "none",
          borderRadius: 8,
          padding: "6px 10px",
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        Recharger
      </button>
      <button
        onClick={dismiss}
        style={{
          background: "transparent",
          color: "#aaa",
          border: "none",
          cursor: "pointer",
          fontSize: 18,
          lineHeight: 1,
        }}
        title="Ignorer"
      >
        ✕
      </button>
    </div>
  );
}

/* --------------------------------------------
                APP
-------------------------------------------- */
function App() {
  const samsungTvNativeBoot = React.useMemo(() => readSamsungTvNativeAppBoot(), []);
  const isSamsungTvNativeApp = !!samsungTvNativeBoot;
  // Viewer v242: when a live Samsung sink is paired, HTML audio is emitted by
  // the television rather than also playing on the remote-control phone.
  // The relay is inert without a verified, regularly refreshed TV heartbeat.
  React.useEffect(() => {
    if (isSamsungTvNativeApp) return;
    return installViewerPhoneAudioRelay();
  }, [isSamsungTvNativeApp]);
  const isSamsungTvLocalStore = samsungTvNativeBoot?.storeMode === "local";
  const themePreviewConfig = React.useMemo(() => readThemePreviewConfig(), []);
  const isThemePreviewFrame = themePreviewConfig.enabled;
  const themePreviewTabRef = React.useRef<Tab>(themePreviewConfig.tab);
  const [isLandscapeViewport, setIsLandscapeViewport] = React.useState(() => {
    try { return !!window.matchMedia?.("(orientation: landscape)")?.matches; } catch { return false; }
  });

  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const media = window.matchMedia("(orientation: landscape)");
    const sync = () => setIsLandscapeViewport(!!media.matches);
    sync();
    try {
      media.addEventListener("change", sync);
      return () => media.removeEventListener("change", sync);
    } catch {
      // Safari / anciennes WebView
      media.addListener(sync);
      return () => media.removeListener(sync);
    }
  }, []);

  // Nettoyage ultra-précoce : avant même le splash/routage, supprimer tout
  // callback OAuth déjà consommé que Chrome/PWA aurait restauré au démarrage.
  React.useState(() => scrubStaleOAuthCallbackUrl());

  const { theme } = useTheme();
useEffect(() => {
  diagMarkStart("boot:App");
  runtimeDiag("boot:App:mounted");
  const raf = requestAnimationFrame(() => {
    diagMarkEnd("boot:App", { phase: "first_raf" }, 120);
  });
  return () => cancelAnimationFrame(raf);
}, []);

useEffect(() => {
  if (!isNasProviderEnabled()) {
    rehydrateSupabaseSession();
  }
}, []);

useEffect(() => {
  installProfilesDiag();
}, []);

useEffect(() => {
  runtimeDiag("boot:nasRestore:disabled_lot2");
  // LOT 2: aucun restore snapshot NAS automatique au démarrage.
  // L'application charge le local d'abord; la synchro NAS reste manuelle.
  return () => {};
}, []);

// 🔒 Cloud stats (events + training) — OFF par défaut pour éviter l'explosion Supabase.
// Activable via SyncCenter (toggle stocké dans localStorage: "cloudStatsEnabled" = "1").
const [cloudStatsEnabled, setCloudStatsEnabled] = useState(() => {
  try {
    return localStorage.getItem("cloudStatsEnabled") === "1";
  } catch {
    return false;
  }
});

// ✅ Auto-backup (Recovery) — OFF par défaut
// Toggle stocké dans localStorage: "dc_auto_backup_enabled" = "1"
const [autoBackupEnabled, setAutoBackupEnabled] = useState(() => {
  try {
    return localStorage.getItem("dc_auto_backup_enabled") === "1";
  } catch {
    return false;
  }
});

useEffect(() => {
  const onStorage = (e) => {
    if (!e || e.key !== "cloudStatsEnabled") return;
    setCloudStatsEnabled(e.newValue === "1");
  };
  const onCustom = () => {
    try {
      setCloudStatsEnabled(localStorage.getItem("cloudStatsEnabled") === "1");
    } catch {}
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("cloudStatsEnabledChanged", onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("cloudStatsEnabledChanged", onCustom);
  };
}, []);

useEffect(() => {
  const onStorage = (e) => {
    if (!e || e.key !== "dc_auto_backup_enabled") return;
    setAutoBackupEnabled(e.newValue === "1");
  };
  const onCustom = () => {
    try {
      setAutoBackupEnabled(localStorage.getItem("dc_auto_backup_enabled") === "1");
    } catch {}
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("dcAutoBackupEnabledChanged", onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("dcAutoBackupEnabledChanged", onCustom);
  };
}, []);


  useEffect(() => {
    migrateLocalStorageToIndexedDB();
  }, []);

  // Sync Supabase legacy désactivée : la synchro passe désormais par le NAS manuel.
  useEffect(() => {}, [cloudStatsEnabled]);

  // LOT20 legacy désactivé pour éviter toute écriture Supabase automatique.
  useTrainingAutoSync(false);

  // ✅ Auto-backup léger (Recovery) — déclenché quand l'app passe en background
  useAutoBackup(!!autoBackupEnabled);

  // ============================================================
  // ✅ CLOUD SNAPSHOT SYNC (source unique Supabase)
  // ============================================================
  const online = useAuthOnline();
  // Music sessions must also be isolated on routes without the audio player.
  React.useLayoutEffect(() => {
    if (online.ready && setMusicAccountOwner(online.userId || null)) clearExternalMusicSelection();
  }, [online.ready, online.userId]);
  // ORGANIZATIONS V3 — le contexte PERSO / ORGANISATION est global à l'application.
  const organizationUserId = String((online as any)?.userId || (online as any)?.user?.id || "") || null;
  const [organizationWorkspace, setOrganizationWorkspaceState] = React.useState<OrganizationWorkspace>(() => loadOrganizationWorkspace(organizationUserId));
  React.useEffect(() => {
    setOrganizationWorkspaceState(loadOrganizationWorkspace(organizationUserId));
  }, [organizationUserId]);
  React.useEffect(() => {
    const onWorkspaceChange = (event: Event) => {
      const detail = (event as CustomEvent<OrganizationWorkspace>)?.detail;
      setOrganizationWorkspaceState(detail?.kind ? detail : loadOrganizationWorkspace(organizationUserId));
    };
    window.addEventListener(ORGANIZATION_WORKSPACE_EVENT, onWorkspaceChange as EventListener);
    return () => window.removeEventListener(ORGANIZATION_WORKSPACE_EVENT, onWorkspaceChange as EventListener);
  }, [organizationUserId]);
  const activeOrganizationId = organizationWorkspace.kind === "organization" ? organizationWorkspace.organizationId : null;
  const organizationMode = !!activeOrganizationId;
  // PROFILES V7: on désactive l'hydratation automatique du store depuis le cloud
  // (elle écrasait des données locales et créait des états impossibles à déboguer).
  const [cloudHydrated, setCloudHydrated] = React.useState(false);
  const [cloudCanSync, setCloudCanSync] = React.useState(false);

  // (legacy) Référence conservée pour logs/diagnostic éventuels.
  const cloudHydratedUserRef = React.useRef<string>("");

  const cloudPushTimerRef = React.useRef<number | null>(null);
  const cloudSyncOnRef = React.useRef(false);
  const clearCloudFallbackPushTimer = React.useCallback(() => {
    if (cloudPushTimerRef.current) {
      window.clearTimeout(cloudPushTimerRef.current);
      cloudPushTimerRef.current = null;
    }
  }, []);

  const [store, setStoreRaw] = React.useState<Store>(() => {
    // TV autonome : on charge le vrai store local Tizen/IndexedDB exactement
    // comme l'application. Le seed injecté par le téléphone n'est utilisé que
    // pour le mode mirror/companion.
    if (!samsungTvNativeBoot || isSamsungTvLocalStore) return initialStore;
    const tvProfiles = Array.isArray(samsungTvNativeBoot.profiles)
      ? samsungTvNativeBoot.profiles.map((profile: any) => ({
          id: String(profile?.id || ""),
          name: String(profile?.name || "Joueur"),
          avatarDataUrl: typeof profile?.avatar === "string" && profile.avatar.startsWith("data:") ? profile.avatar : null,
          avatarUrl: typeof profile?.avatar === "string" && !profile.avatar.startsWith("data:") ? profile.avatar : undefined,
          countryCode: String(profile?.countryCode || ""),
          stats: profile?.stats && typeof profile.stats === "object" ? profile.stats : undefined,
          source: "samsung-tv",
        }))
      : [];
    return {
      ...initialStore,
      profiles: tvProfiles,
      activeProfileId: samsungTvNativeBoot.activeProfileId || tvProfiles[0]?.id || null,
      settings: { ...(initialStore.settings as any), ...(samsungTvNativeBoot.settings || {}) } as any,
    } as Store;
  });

  // V19 — STORE MONOTONE POUR L'AVATAR DU PROFIL.
  // Toute mutation asynchrone (auth, NAS, hydratation média, cache, route) passe
  // par ce setter. Une révision d'avatar plus ancienne ne peut donc plus écraser
  // la photo choisie plus récemment, quelle que soit la source du snapshot tardif.
  const setStore = React.useCallback((action: React.SetStateAction<Store>) => {
    setStoreRaw((previous) => {
      const candidate = typeof action === "function"
        ? (action as (value: Store) => Store)(previous)
        : action;
      return protectNewerProfileAvatars(previous, candidate);
    });
  }, []);

  // 🛡️ Garde-fou UI anti-disparition profils locaux.
  // Si un flux asynchrone injecte provisoirement profiles: [], on restaure
  // immédiatement le dernier cache sûr au lieu de laisser l'écran Profils à 0.
  React.useEffect(() => {
    try {
      if ((store?.profiles?.length || 0) > 0) return;
      const cached = getCachedLocalProfilesForSafety();
      if (!cached?.profiles?.length) return;
      setStore((prev: any) => {
        if ((prev?.profiles?.length || 0) > 0) return prev;
        return {
          ...prev,
          profiles: cached.profiles,
          activeProfileId: prev?.activeProfileId || cached.activeProfileId || cached.profiles[0]?.id || null,
        } as any;
      });
    } catch {}
  }, [(store?.profiles?.length || 0), (store as any)?.activeProfileId]);

  const hasMeaningfulLocalCloudData = React.useMemo(() => {
    return (
      (store?.profiles?.length || 0) > 0 ||
      !!(store as any)?.activeProfileId ||
      (store?.friends?.length || 0) > 0 ||
      (store?.history?.length || 0) > 0 ||
      ((store as any)?.dartSets?.length || 0) > 0
    );
  }, [
    (store?.profiles?.length || 0),
    (store as any)?.activeProfileId,
    (store?.friends?.length || 0),
    (store?.history?.length || 0),
    ((store as any)?.dartSets?.length || 0),
  ]);

  // ============================================================


  // ✅ DEFAULT TAB = gameSelect (si boot OK). Les flows auth/hash peuvent override.
  // ✅ IMPORTANT: GameSelect doit toujours s'afficher (après intro)
  const [tab, setTab] = React.useState<Tab>(() => {
    if (isThemePreviewFrame) return themePreviewConfig.tab;
    if (samsungTvNativeBoot?.tab) return String(samsungTvNativeBoot.tab) as Tab;

    // SITE WEB PUBLIC : /landing est la landing officielle.
    // La racine / reste l'entrée normale de l'application.
    // Les routes hash (#/gameSelect, auth, online, etc.) continuent d'ouvrir l'application.
    // On exclut les builds natifs Capacitor afin de conserver le démarrage direct de l'app Android.
    const h = String(window.location.hash || "");
    const path = String(window.location.pathname || "/").replace(/\/+$/, "") || "/";
    const isNativeCapacitor = Boolean((window as any)?.Capacitor?.isNativePlatform?.());
    if (!isNativeCapacitor && path === "/landing" && !h) return "public_landing";
    if (getPublicCompetitionIdFromHash(h)) return "tournament_view";

    return "gameSelect";
  });

  // P0 V13 — route logique globale pour les garde-fous runtime.
  // window.location reste souvent sur #/ dans cette app, donc les diagnostics/timers
  // ne pouvaient pas savoir qu'un callback appartenait à une ancienne page.
  React.useLayoutEffect(() => {
    try {
      const previous = String((window as any).__mscActiveTab || "");
      const next = String(tab || "");
      (window as any).__mscActiveTab = next;
      document.documentElement.dataset.mscActiveTab = next;
      if (next === "kids") { void hideAllInlineGoogleAds(); void removeNativeBanner(); }
      window.dispatchEvent(new CustomEvent("msc:route-change", { detail: { fromTab: previous, toTab: next, at: Date.now() } }));
    } catch {}
  }, [tab]);

  const themePageScope = getThemePageScope(tab);
  const themedPageBackground = theme.pageBackground || theme.bg;
  const routedPageBackground = themePageScope === "off"
    ? undefined
    : themePageScope === "soft"
      ? `linear-gradient(rgba(3,5,8,.82), rgba(3,5,8,.88)), ${themedPageBackground}`
      : themedPageBackground;

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.dataset.dcThemePageScope = themePageScope;
    return () => {
      delete document.documentElement.dataset.dcThemePageScope;
    };
  }, [themePageScope]);

  useEffect(() => {
    trackRender("App");
    crashGuardTrackRender();
  }, []);

  useEffect(() => {
    startCrashGuard({
      memorySoftLimitMB: 700,
      memoryHardLimitMB: 900,
      maxHistoryEntries: 250,
      maxRenderPerMinute: 500,
      avatarMaxSide: 512,
      avatarJpegQuality: 0.72,
      enableAutoTrimHistory: true,
      enableAutoCompressAvatars: true,
      enableEmergencyCleanup: true,
    });
  }, []);


  const [routeParams, setRouteParams] = React.useState<any>(() => {
    if (samsungTvNativeBoot?.params) return samsungTvNativeBoot.params;
    const publicId = getPublicCompetitionIdFromHash(String(window.location.hash || ""));
    return publicId ? { id: publicId, sharedEntry: true, publicSpectator: true } : null;
  });
  const [loading, setLoading] = React.useState(true);
  const appDiagPrevRef = React.useRef<any>(null);
  React.useEffect(() => {
    const next = {
      tab,
      routeView: routeParams?.view ?? null,
      profilesLen: Number(store?.profiles?.length || 0),
      activeProfileId: (store as any)?.activeProfileId ?? null,
      selfStatus: (store as any)?.selfStatus ?? null,
      historyLen: Number(store?.history?.length || 0),
      dartSetsLen: Number(((store as any)?.dartSets?.length) || 0),
      cloudHydrated,
      cloudCanSync,
      loading,
      showSplash,
      activeSport: activeSport ?? null,
    };
    const prev = appDiagPrevRef.current;
    const changed = diffShallow(prev || {}, next);
    const count = profilesDiagIncrement("app_render");
    if (next.tab === "profiles" || prev?.tab === "profiles") {
      profilesDiagLog("app-render", { count, changed, next });
    }
    appDiagPrevRef.current = next;
  });
  const loadedStoreScopeRef = React.useRef<string | null>(null);
  const bootStoreLoadedRef = React.useRef(false);
  // Keep the last known identity in locally owned tournaments even if a profile
  // is edited and then deleted before the tournament page is reopened.
  React.useEffect(() => {
    if (loading || !online?.ready || !bootStoreLoadedRef.current || isThemePreviewFrame || isSamsungTvNativeApp || tab === "tournament_view") return;
    const scope = getStorageUser();
    if (loadedStoreScopeRef.current !== scope) return;
    const profiles = Array.isArray(store.profiles) ? store.profiles : [];
    if (!profiles.length) return;
    const ownerIds = new Set([String((store as any).activeProfileId || ""), String(scope || ""), String((online as any)?.user?.id || ""), String((online as any)?.profile?.id || "")].filter(Boolean));
    const localIds = new Set(profiles.map(p=>String(p.id)));
    let cancelled=false;
    void listTournamentsLocalAsync().then(rows=>{
      if(cancelled || getStorageUser()!==scope) return;
      for(const row of rows){
        const current=getTournamentLocal(String(row.id));
        if(!current || current.__publicSnapshot || current.onlineCompetitionId || String(current.source||"local")!=="local")continue;
        const owner=String(current.ownerProfileId||""), onlineOwner=String(current.ownerOnlineUserId||"");
        if(onlineOwner ? !ownerIds.has(onlineOwner) : owner && !localIds.has(owner) && !ownerIds.has(owner))continue;
        const updated=refreshTournamentProfileSnapshots(current,profiles);
        if(updated!==current)upsertTournamentLocal(updated);
      }
    }).catch(error=>console.warn("[Competition] Synchronisation locale des profils",error));
    return ()=>{cancelled=true;};
  }, [store.profiles, (store as any).activeProfileId, loading, online?.ready, organizationUserId, tab, isThemePreviewFrame, isSamsungTvNativeApp]);
  const stabilityPrevActiveRef = React.useRef<any>(null);
  React.useEffect(() => {
    const activeId = String((store as any)?.activeProfileId || "");
    const active = (store as any)?.profiles?.find((p: any) => String(p?.id || "") === activeId) || null;
    const nextFp = profileStabilityFingerprint(active);
    const prevFp = stabilityPrevActiveRef.current;
    if (prevFp && nextFp) {
      const prevAvatar = prevFp?.avatar || {};
      const nextAvatar = nextFp?.avatar || {};
      const prevStats = prevFp?.stats || {};
      const nextStats = nextFp?.stats || {};
      const prevStatsSignal = Number(prevStats.avg3 || 0) + Number(prevStats.bestVisit || 0) + Number(prevStats.bestCheckout || 0) + Number(prevStats.games || 0) + Number(prevStats.wins || 0);
      const nextStatsSignal = Number(nextStats.avg3 || 0) + Number(nextStats.bestVisit || 0) + Number(nextStats.bestCheckout || 0) + Number(nextStats.games || 0) + Number(nextStats.wins || 0);
      if (prevAvatar.present && !nextAvatar.present) {
        logProfileStabilityAudit("avatar-lost-regression", store, { source: "app-store-watch", before: prevFp, after: nextFp });
      } else if (Number(prevAvatar.avatarUpdatedAt || 0) > Number(nextAvatar.avatarUpdatedAt || 0)) {
        logProfileStabilityAudit("avatar-stale-overwrite-regression", store, { source: "app-store-watch", before: prevFp, after: nextFp });
      }
      if (prevStatsSignal > 0 && nextStatsSignal === 0) {
        logProfileStabilityAudit("stats-zero-regression", store, { source: "app-store-watch", before: prevFp, after: nextFp });
      }
    }
    stabilityPrevActiveRef.current = nextFp;
  }, [store]);


  // ✅ ONLINE→LOCAL BRIDGE (COMPTE UTILISATEUR UNIQUE)
  // - Si l’utilisateur est connecté Supabase mais qu’aucun profil local actif n’existe,
  //   on crée / lie un profil local et on le met actif.
  // - Évite le loop "reconnexion demandée à chaque ouverture" (pas de profil local actif).
  // ============================================================
  React.useEffect(() => {
    if (loading) return;
    if (!online?.ready) return;
    if (online.status !== "signed_in") return;

    const user = (online as any)?.user || (online as any)?.session?.user || null;
    const uid = String(
      user?.user_metadata?.supabase_user_id ||
      (online as any)?.session?.supabaseUserId ||
      user?.id ||
      ""
    ).trim();
    if (!uid) return;

    // ISOLATION COMPTE : le bridge profil n'a le droit de toucher le store qu'APRÈS
    // que le namespace de ce même utilisateur a réellement fini de charger.
    // IMPORTANT : il ne dépend PAS de `cloudHydrated`. L'identité légère du
    // compte (pseudo/avatar/préférences) vient de Supabase `profiles` et doit se
    // synchroniser même si la restauration lourde NAS/R2/Drive est encore en
    // arrière-plan ou indisponible.
    if (String(getStorageUser() || "").trim() !== uid) return;
    if (!bootStoreLoadedRef.current || loadedStoreScopeRef.current !== uid) return;

    // IMPORTANT : une session connectée ne doit jamais rester bloquée sur
    // « Récupération de ton profil connecté » simplement parce que le cloud NAS/R2
    // est indisponible ou qu'un scope local fraîchement réparé est vide. Une fois
    // le store du compte chargé, le bridge COMPTE -> MON PROFIL doit TOUJOURS
    // garantir un profil joueur local. S'il existe un ancien profil lié il est
    // conservé ; sinon le profil Supabase devient le premier profil de ce compte.

    // ✅ ACCOUNT CORE : le compte réseau n'est pas un deuxième joueur.
    // ensureLocalProfileForOnlineUser conserve/rattache le profil local canonique
    // et n'utilise l'UID Supabase comme id joueur que lorsqu'aucun profil local
    // n'existe réellement sur cet appareil.

    try {
      setStore((prev) => {
        const beforeId = String((prev as any)?.activeProfileId || "");
        const beforeProfile = (prev as any)?.profiles?.find((p: any) => String(p?.id || "") === beforeId) || null;
        const next = ensureLocalProfileForOnlineUser(prev as any, user as any, (online as any)?.profile ?? null) as any;
        const afterId = String((next as any)?.activeProfileId || "");
        const afterProfile = (next as any)?.profiles?.find((p: any) => String(p?.id || "") === afterId) || null;
        const beforeFp = profileStabilityFingerprint(beforeProfile);
        const afterFp = profileStabilityFingerprint(afterProfile);
        if (beforeId !== afterId) {
          logProfileStabilityAudit("identity-change-online-bridge", next, { source: "online-local-bridge", beforeId, afterId, onlineUid: uid });
        } else if (JSON.stringify(beforeFp) !== JSON.stringify(afterFp)) {
          logProfileStabilityAudit("profile-change-online-bridge", next, { source: "online-local-bridge", onlineUid: uid, before: beforeFp, after: afterFp });
        }
        // Ce bridge est une mutation réelle du store (binding, avatar distant,
        // suppression d'un alias technique). Il doit emprunter le même chemin
        // de persistance que `update()` ; sinon la réparation disparaît au reboot.
        if (next !== prev) {
          try { scheduleStorePersist(next as Store); } catch {}
        }
        return next;
      });

      // Si on est encore sur un écran de démarrage auth/profil, on bascule vers l'app
      if (
        (tab === "account_start" ||
          tab === "auth_start" ||
          tab === "auth_v7_login" ||
          tab === "auth_v7_signup") &&
        !isStandalonePublicHash(String(window.location.hash || ""))
      ) {
        setRouteParams(null);
        setTab("gameSelect");
      }
    } catch (e) {
      console.warn("[online→local] bridge failed", e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    loading,
    online?.ready,
    online?.status,
    (online as any)?.user?.id,
    (online as any)?.profile?.nickname,
    (online as any)?.profile?.displayName,
    (online as any)?.profile?.avatarUrl,
    (online as any)?.profile?.country,
    (online as any)?.profile?.updatedAt,
    JSON.stringify(((online as any)?.profile?.preferences || {})),
    JSON.stringify(((online as any)?.profile?.privateInfo || {})),
    (store?.profiles?.length || 0),
    (store as any)?.activeProfileId,
    tab,
  ]);

  // V19 — IDENTITÉ COMPTE MULTI-APPAREILS.
  // L'UID Supabase identifie le compte ; `canonicalLocalProfileId` identifie le
  // joueur MON PROFIL à travers les appareils. On l'écrit une seule fois dans
  // `profiles.private_info` puis les nouveaux appareils recréent exactement le
  // même profile.id au lieu d'inventer un identifiant local différent.
  const canonicalProfileRemoteSyncRef = React.useRef<string>("");
  React.useEffect(() => {
    if (loading || !online?.ready || online?.status !== "signed_in") return;
    const user = (online as any)?.user || null;
    const uid = String(user?.user_metadata?.supabase_user_id || user?.id || "").trim();
    if (!uid || String(getStorageUser() || "").trim() !== uid) return;
    if (!bootStoreLoadedRef.current || loadedStoreScopeRef.current !== uid) return;

    const canonical = getCanonicalAccountProfileFromStore(store as any, uid) as any;
    const canonicalId = String(canonical?.id || "").trim();
    if (!canonicalId) return;

    const onlineProfile: any = (online as any)?.profile || null;
    if (!onlineProfile) return;
    const remotePrivate = { ...(onlineProfile?.privateInfo || onlineProfile?.private_info || {}) };
    const remoteCanonicalId = String(remotePrivate?.canonicalLocalProfileId || remotePrivate?.canonicalProfileId || "").trim();

    // Un mapping déjà présent dans Supabase accompagne le compte sur tous les
    // appareils : un téléphone avec un vieux store local n'a JAMAIS le droit de
    // le remplacer par son activeProfileId du moment. On répare seulement le
    // binding local ; accountBridge se charge ensuite de réhydrater/rekeyer le
    // profil technique éventuel.
    if (remoteCanonicalId) {
      if (remoteCanonicalId !== canonicalId) {
        bindCanonicalAccountProfileId(uid, remoteCanonicalId);
      }
      return;
    }

    // Premier appareil / ancien compte sans mapping : seed unique côté Supabase.
    const signature = `${uid}:${canonicalId}:seed`;
    if (canonicalProfileRemoteSyncRef.current === signature) return;
    canonicalProfileRemoteSyncRef.current = signature;

    void onlineApi.updateProfile({
      privateInfo: {
        ...remotePrivate,
        canonicalLocalProfileId: canonicalId,
        onlineUserId: uid,
        accountUserId: uid,
      },
    }).catch((error: any) => {
      canonicalProfileRemoteSyncRef.current = "";
      console.warn("[account-profile] canonical profile id seed skipped", error);
    });
  }, [
    loading,
    online?.ready,
    online?.status,
    (online as any)?.user?.id,
    (online as any)?.profile?.privateInfo?.canonicalLocalProfileId,
    (online as any)?.profile?.private_info?.canonicalLocalProfileId,
    (store as any)?.activeProfileId,
    (store?.profiles?.length || 0),
  ]);

  const currentTabRef = React.useRef<Tab | string>(tab as any);
  React.useEffect(() => {
    currentTabRef.current = tab as any;
    try {
      (window as any).__mscActiveTab = String(tab || "");
      document.documentElement.dataset.mscGameplay = isGameplayRouteName(tab) ? "1" : "0";
    } catch {}
  }, [tab]);

  React.useEffect(() => {
    const routeName = String(tab || "");
    runtimeDiag("route:tab", { tab: routeName });
  }, [tab]);

  const storePersistTimerRef = React.useRef<number | null>(null);
  const storePersistIdleRef = React.useRef<number | null>(null);
  const pendingStorePersistRef = React.useRef<Store | null>(null);
  const persistStoreInFlightRef = React.useRef(false);
  const lastScheduledStoreRef = React.useRef<Store | null>(null);
  const lastPersistAtRef = React.useRef<number>(0);
  const lastPersistSignatureRef = React.useRef<string>("");
  const lastScheduledSignatureRef = React.useRef<string>("");

  const flushPendingStorePersist = React.useCallback(async (reason = "manual") => {
    // COUNT FIX NAS V1: un push manuel NAS ne doit pas lire l'ancien IDB
    // pendant qu'un saveStore auto-idle est encore en cours. On attend brièvement,
    // puis on prend toujours le dernier snapshot React planifié.
    const waitStart = Date.now();
    while (persistStoreInFlightRef.current && Date.now() - waitStart < 4500) {
      await new Promise((resolve) => window.setTimeout(resolve, 80));
    }
    if (persistStoreInFlightRef.current) return false;
    const latest = pendingStorePersistRef.current || lastScheduledStoreRef.current;
    pendingStorePersistRef.current = null;
    if (!latest) return false;
    const latestSignature = buildStorePersistSignatureForPerf(latest as any);
    persistStoreInFlightRef.current = true;
    const activeTab = String(currentTabRef.current || "");
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    try {
      await saveStore(latest);
      lastPersistAtRef.current = Date.now();
      lastPersistSignatureRef.current = latestSignature;
      lastScheduledSignatureRef.current = latestSignature;
    } catch {}
    const dt = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
    const payload = {
      tab: activeTab,
      reason,
      durationMs: Math.round(dt * 10) / 10,
      profiles: ((latest as any)?.profiles || []).length || 0,
      bots: ((latest as any)?.bots || []).length || 0,
      dartSets: ((latest as any)?.dartSets || []).length || 0,
    };
    if (payload.durationMs >= 50) runtimeDiag(payload.durationMs >= 120 ? "app:flushStore:slow" : "app:flushStore", payload);
    try { profilesDiagLog(dt >= 120 ? "store-persist-slow" : "store-persist", payload); } catch {}
    if (dt >= 120) {
      try { console.warn("[perf] saveStore slow", payload); } catch {}
    }
    persistStoreInFlightRef.current = false;
    return true;
  }, []);

  const scheduleStorePersist = React.useCallback((snapshot: Store) => {
    if (!snapshot) return;
    // Toujours signaler la mutation au synchroniseur privé : sa signature
    // inclut l'intégralité des profils locaux, contrairement à la signature
    // performance du store qui peut volontairement ignorer certains champs.
    try {
      window.dispatchEvent(new CustomEvent(ACCOUNT_OWNED_STORE_MUTATED_EVENT, {
        detail: { profiles: Array.isArray((snapshot as any)?.profiles) ? (snapshot as any).profiles : [] },
      }));
    } catch {}
    const nextSignature = buildStorePersistSignatureForPerf(snapshot as any);
    if (!pendingStorePersistRef.current && nextSignature === lastPersistSignatureRef.current) {
      return;
    }
    if (pendingStorePersistRef.current && nextSignature === lastScheduledSignatureRef.current) {
      pendingStorePersistRef.current = snapshot;
      lastScheduledStoreRef.current = snapshot;
      return;
    }
    pendingStorePersistRef.current = snapshot;
    lastScheduledStoreRef.current = snapshot;
    lastScheduledSignatureRef.current = nextSignature;
    if (storePersistTimerRef.current != null) {
      window.clearTimeout(storePersistTimerRef.current);
      storePersistTimerRef.current = null;
    }
    try {
      profilesDiagLog("store-persist-deferred", {
        tab: String(currentTabRef.current || ""),
        reason: "local_only_runtime",
        profiles: ((snapshot as any)?.profiles || []).length || 0,
        bots: ((snapshot as any)?.bots || []).length || 0,
        dartSets: ((snapshot as any)?.dartSets || []).length || 0,
      });
    } catch {}

    // PERF V2:
    // On garde la garantie NAS (un push manuel force toujours __flushLocalStoreNow),
    // mais on évite de déclencher saveStore pendant les micro-navigations/carrousels.
    // Le flush automatique est repoussé et lancé en idle quand possible.
    if (typeof window !== "undefined") {
      storePersistTimerRef.current = window.setTimeout(() => {
        storePersistTimerRef.current = null;
        const run = () => { void flushPendingStorePersist("auto-idle"); };
        const ric = (window as any).requestIdleCallback;
        if (typeof ric === "function") {
          storePersistIdleRef.current = ric(run, { timeout: 2500 }) as any;
        } else {
          window.setTimeout(run, 120);
        }
      }, 1800);
    }
  }, [flushPendingStorePersist]);

  React.useEffect(() => {
    const handleHidden = () => {
      try {
        if (document.visibilityState === "hidden" && pendingStorePersistRef.current) {
          void flushPendingStorePersist("hidden");
        }
      } catch {}
    };
    const handlePageHide = () => { if (pendingStorePersistRef.current) void flushPendingStorePersist("pagehide"); };
    try { (window as any).__flushLocalStoreNow = (reason?: string) => flushPendingStorePersist(String(reason || "manual")); } catch {}
    try { (window as any).__isStorePersistInFlight = () => !!persistStoreInFlightRef.current; } catch {}
    document.addEventListener("visibilitychange", handleHidden);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      if (storePersistTimerRef.current != null) {
        window.clearTimeout(storePersistTimerRef.current);
        storePersistTimerRef.current = null;
      }
      try {
        if (storePersistIdleRef.current != null && typeof (window as any).cancelIdleCallback === "function") {
          (window as any).cancelIdleCallback(storePersistIdleRef.current);
        }
        storePersistIdleRef.current = null;
      } catch {}
      document.removeEventListener("visibilitychange", handleHidden);
      window.removeEventListener("pagehide", handlePageHide);
      try { delete (window as any).__flushLocalStoreNow; } catch {}
      try { delete (window as any).__isStorePersistInFlight; } catch {}
    };
  }, [flushPendingStorePersist]);

  // ✅ SPORT-AWARE : utilisé pour Home/Games (runtime-safe)
  const sportApi: any = useSport() as any;
  const sportFromCtx: StartGameId = (sportApi?.sport ?? "darts") as any;
  const setSportCtx: undefined | ((s: StartGameId) => void) = sportApi?.setSport;

  // ✅ Runtime sport (sans reload / sans relancer intro)
  const [activeSport, setActiveSport] = React.useState<StartGameId>(() => {
    if (samsungTvNativeBoot?.sportId) return samsungTvNativeBoot.sportId as StartGameId;
    try {
      const v = localStorage.getItem(START_GAME_KEY) as StartGameId | null;
      if (isPrecisionSport(v) && isAndroidStoreV1Runtime() && !isAndroidStoreV1SportAllowed(v)) return "darts";
      return v ?? (sportFromCtx || "darts");
    } catch {
      return sportFromCtx || "darts";
    }
  });

  React.useEffect(() => {
    try {
      setCrashContext({
        route: String(tab ?? ""),
        sport: String(activeSport ?? sportFromCtx ?? ""),
        routeParams:
          routeParams == null
            ? null
            : safeRouteParamsForCrash(routeParams),
        activeProfileId: (store as any)?.activeProfileId ?? null,
      });
    } catch {}
  }, [tab, activeSport, sportFromCtx, routeParams, (store as any)?.activeProfileId]);

  // Sync: si SportContext change (GameSelect / autre), on reflète
  React.useEffect(() => {
    if (!sportFromCtx) return;
    setActiveSport(sportFromCtx);
  }, [sportFromCtx]);

  // ✅ Listen Settings → runtime switch (dc:sport-change)
  React.useEffect(() => {
    const handler = (e: any) => {
      const requested = (e?.detail?.sport ?? e?.detail?.game ?? "darts") as StartGameId;
      const next = isPrecisionSport(requested) && isAndroidStoreV1Runtime() && !isAndroidStoreV1SportAllowed(requested) ? "darts" : requested;

      setActiveSport(next);

      try {
        localStorage.setItem(START_GAME_KEY, next);
      } catch {}

      // Si SportContext expose setSport, on l’actualise aussi (sinon, on reste runtime-only)
      try {
        if (typeof setSportCtx === "function") setSportCtx(next);
      } catch {}
    };

    window.addEventListener("dc:sport-change", handler as any);
    return () => window.removeEventListener("dc:sport-change", handler as any);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setSportCtx]);

  // ✅ SPLASH gate (ne s'affiche pas pendant les flows auth)
  const [showSplash, setShowSplash] = React.useState(() => {
    if (isSamsungTvNativeApp) return false;
    if (isThemePreviewFrame) return false;
    const h = String(window.location.hash || "");
    const isNativeCapacitor = Boolean((window as any)?.Capacitor?.isNativePlatform?.());
    const isPublicWebRoot = !isNativeCapacitor && !h;
    const isAuthFlow =
    isPublicWebRoot ||
    h.startsWith("#/welcome") ||
    h.startsWith("#/auth/callback") ||
    h.startsWith("#/auth/reset") ||
    h.startsWith("#/auth/forgot") ||
    h.startsWith("#/auth/login") ||
    h.startsWith("#/auth/signup") ||
    h.startsWith("#/account/start") ||
    isStandalonePublicHash(h);
    // INTRO OFF = aucun écran animé, aucun délai : GameSelect est rendu directement.
    return !isAuthFlow && getStartupIntroEnabled();
  });

  // 🛟 SAFETY NET : ne JAMAIS bloquer l'app sur le splash
  React.useEffect(() => {
    if (!showSplash) return;
    const hardTimeout = window.setTimeout(() => {
      console.warn("[Splash] forced exit (safety timeout)");
      setShowSplash(false);
    }, 8000);
    return () => window.clearTimeout(hardTimeout);
  }, [showSplash]);

  React.useEffect(() => {
    if (!isThemePreviewFrame) return;
    setShowSplash(false);
    setRouteParams(null);
    setTab(themePreviewTabRef.current);

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as any;
      if (!data || data.type !== "dc-theme-preview-route") return;
      const next = String(data.tab || "") as Tab;
      if (!THEME_PREVIEW_ALLOWED_TABS.includes(next)) return;
      themePreviewTabRef.current = next;
      setRouteParams(null);
      setTab(next);
      try { window.scrollTo({ top: 0, left: 0, behavior: "auto" }); } catch {}
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [isThemePreviewFrame]);

  /* Boot: persistance + nettoyage localStorage + warm-up (SANS SFX UI) */
  React.useEffect(() => {
    ensurePersisted().catch(() => {});
    purgeLegacyLocalStorageIfNeeded();
  }, []);

  React.useEffect(() => {
    if (loading || showSplash) return;

    // MOBILE PERF V157: warmAggOnce() calls History.list() on first run.
    // Keep that legacy one-shot backfill, but avoid reading the entire history
    // during mobile boot/navigation. The first statistics/history visit triggers
    // it instead. Desktop behavior remains unchanged.
    const constrained = (() => {
      try {
        const nav: any = navigator;
        return /Android|iPhone|iPad|iPod|Mobile/i.test(nav?.userAgent || "") ||
          (Number(nav?.deviceMemory || 8) > 0 && Number(nav?.deviceMemory || 8) <= 4) ||
          (Number(nav?.hardwareConcurrency || 8) > 0 && Number(nav?.hardwareConcurrency || 8) <= 4);
      } catch { return false; }
    })();
    const statsRoute = /stats|history|historique/i.test(String(tab || ""));
    if (constrained && !statsRoute) return;

    let cancelled = false;
    const run = () => {
      if (cancelled || isGameplayRouteName(currentTabRef.current)) return;
      if (constrained && !/stats|history|historique/i.test(String(currentTabRef.current || ""))) return;
      try { if (document.visibilityState === "hidden") return; } catch {}
      void warmAggOnce();
    };

    try {
      const ric = (window as any).requestIdleCallback;
      if (typeof ric === "function") {
        // Never force the scan via an idle timeout on a busy phone.
        const id = constrained ? ric(run) : ric(run, { timeout: 1800 });
        return () => {
          cancelled = true;
          try { (window as any).cancelIdleCallback?.(id); } catch {}
        };
      }
    } catch {}

    const t = window.setTimeout(run, constrained ? 1800 : 350);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [loading, showSplash, tab]);

  /* Restore online session automatique désactivé en mode NAS. */

  // ✅ NEW: détecte les liens email Supabase via hash (+ /online)
  React.useEffect(() => {
    const applyHashRoute = () => {
      const h = String(window.location.hash || "");
      trackRoute(h || "#/");
      crashGuardTrackRoute(h || "#/");

      if (h === "#/welcome" || h.startsWith("#/welcome?") || h.startsWith("#/welcome/darts/")) {
        setShowSplash(false);
        setRouteParams(null);
        setTab("public_landing");
        return;
      }
      if (h.startsWith("#/auth/callback")) {
        setShowSplash(false);
        setRouteParams(null);
        setTab("auth_callback");
        return;
      }
      if (h.startsWith("#/auth/reset")) {
        setShowSplash(false);
        setRouteParams(null);
        setTab("auth_reset");
        return;
      }
      if (h.startsWith("#/auth/forgot")) {
        setShowSplash(false);
        setRouteParams(null);
        setTab("auth_forgot");
        return;
      }
      const publicCompetitionId = getPublicCompetitionIdFromHash(h);
      if (publicCompetitionId) {
        setShowSplash(false);
        setRouteParams({ id: publicCompetitionId, sharedEntry: true, publicSpectator: true });
        setTab("tournament_view");
        return;
      }
      if (h.startsWith("#/competition/")) {
        // Compatibilité des anciens liens de compétition, sans les classer
        // comme publications publiques protégées par leur ID tour-public-.
        const competitionId = decodeURIComponent(h.slice("#/competition/".length).split(/[?#]/)[0] || "").trim();
        setShowSplash(false);
        setRouteParams(competitionId ? { id: competitionId, sharedEntry: true } : null);
        setTab("tournament_view");
        return;
      }
      if (h.startsWith("#/online")) {
        setRouteParams(null);
        setTab("online");
        return;
      }
      if (h.startsWith("#/venue-board/")) {
        const venueToken = decodeURIComponent(h.slice("#/venue-board/".length).split(/[?#]/)[0] || "").trim();
        setShowSplash(false);
        setRouteParams({ venueToken });
        setTab("organization_venue_board");
        return;
      }
      if (h.startsWith("#/venue/")) {
        const venueToken = decodeURIComponent(h.slice("#/venue/".length).split(/[?#]/)[0] || "").trim();
        setShowSplash(false);
        setRouteParams({ venueToken });
        setTab("organization_venue_scan");
        return;
      }
      if (h.startsWith("#/organization/")) {
        const raw = h.slice("#/organization/".length);
        const [sectionRaw, queryRaw = ""] = raw.split("?");
        const section = String(sectionRaw || "home").toLowerCase();
        const routeMap: Record<string, Tab> = {
          home: "organization_home",
          more: "organization_more",
          agenda: "organization_calendar",
          members: "organization_members",
          teams: "organization_teams",
          competitions: "organization_competitions",
          stats: "organization_stats",
          communication: "organization_communication",
          federations: "organization_federations",
          venue: "organization_venue",
          admin: "organization_admin",
        };
        const viewMap: Record<string, string> = { home: "home", more: "more", agenda: "calendar", members: "members", teams: "groups", competitions: "competitions", stats: "stats", communication: "communication", federations: "federations", venue: "venue", admin: "admin" };
        const id = new URLSearchParams(queryRaw).get("id") || "";
        setRouteParams({ organizationId: id || undefined, workspaceMode: true, view: viewMap[section] || "home" });
        setTab(routeMap[section] || "organization_home");
        return;
      }
      if (h.startsWith("#/club-shop/")) {
        const organizationId = decodeURIComponent(h.slice("#/club-shop/".length).split(/[?#]/)[0] || "").trim();
        setShowSplash(false);
        setRouteParams({ organizationId });
        setTab("organization_public_shop");
        return;
      }
      if (h.startsWith("#/organizations")) {
        setRouteParams(null);
        setTab("organizations");
        return;
      }
      if (h.startsWith("#/messages")) {
        setRouteParams(null);
        setTab("messages");
        return;
      }
      if (h.startsWith("#/live")) {
        setRouteParams(null);
        setTab("live");
        return;
      }
      if (h.startsWith("#/spectator")) {
        setRouteParams(null);
        setTab("spectator");
        return;
      }
      if (h.startsWith("#/x01-device/")) {
        const sessionId = h.replace(/^#\/x01-device\//, "").split(/[?#]/)[0] || null;
        setShowSplash(false);
        setRouteParams(sessionId ? { sessionId } : null);
        setTab("x01_device_camera");
        return;
      }
      if (h.startsWith("#/closest-center-device/")) {
        const sessionId = h.replace(/^#\/closest-center-device\//, "").split(/[?#]/)[0] || null;
        setShowSplash(false);
        setRouteParams(sessionId ? { sessionId } : null);
        setTab("closest_center_device_camera");
        return;
      }
      if (h === "#/cast" || h === "#/cast/" || h === "#/screens" || h === "#/screens/") {
        setRouteParams(null);
        setTab("cast_host");
        return;
      }
      if (h === "#/cast/viewer" || h === "#/screens/viewer") {
        setRouteParams({ screenTab: "viewer" });
        setTab("cast_host");
        return;
      }
      if (h === "#/cast/settings" || h === "#/screens/settings") {
        setRouteParams({ screenTab: "settings" });
        setTab("cast_host");
        return;
      }
      if (h === "#/cast/cast" || h === "#/screens/cast") {
        setRouteParams({ screenTab: "cast" });
        setTab("cast_host");
        return;
      }
      if (h.startsWith("#/cast/join")) {
        setRouteParams(null);
        setTab("cast_join");
        return;
      }
      if (h.startsWith("#/cast/")) {
        const roomId = h.replace(/^#\/cast\//, "").split(/[?#]/)[0] || null;
        setRouteParams(roomId ? { roomId } : null);
        setTab(roomId ? "cast_room" : "cast_host");
        return;
      }
      if (h === "#/viewer" || h === "#/viewer/") {
        setShowSplash(false);
        setRouteParams(null);
        setTab("viewer_host");
        return;
      }
      if (h.startsWith("#/viewer/join")) {
        setShowSplash(false);
        setRouteParams(null);
        setTab("viewer_join");
        return;
      }
      if (h.startsWith("#/viewer/")) {
        const sessionId = h.replace(/^#\/viewer\//, "").split(/[?#]/)[0] || null;
        setShowSplash(false);
        setRouteParams(sessionId ? { sessionId } : null);
        setTab(sessionId ? "viewer_display" : "viewer_host");
        return;
      }
      if (h.startsWith("#/account/start")) {
        setShowSplash(false);
        setRouteParams(null);
        setTab("account_start");
        return;
      }
      if (h.startsWith("#/auth/login")) {
        setShowSplash(false);
        setRouteParams(null);
        setTab("auth_v7_login");
        return;
      }
      if (h.startsWith("#/auth/signup")) {
        setShowSplash(false);
        setRouteParams(null);
        setTab("auth_v7_signup");
        return;
      }
    };

    applyHashRoute();
    window.addEventListener("hashchange", applyHashRoute);
    return () => window.removeEventListener("hashchange", applyHashRoute);
  }, []);

  /* expose supabase globally for debug */
  React.useEffect(() => {
    (window as any).__supabase = supabase;
  }, []);

  /* X01 v1 config */
  const [x01Config, setX01Config] = React.useState<any>(null);

  /* X01 v3 config */
  const [x01ConfigV3, setX01ConfigV3] = React.useState<X01ConfigV3Type | null>(() => (samsungTvNativeBoot?.gameConfig as X01ConfigV3Type | null) || null);

  // Samsung TV companion: route distante appliquée à AppRoot DÉJÀ monté.
  // Ne pas appeler go()/commitGo() ici : cela republierait le même événement
  // vers le téléphone et pourrait créer une boucle de navigation infinie.
  React.useEffect(() => {
    if (!isSamsungTvNativeApp || isSamsungTvLocalStore) return;
    const applyPhoneRoute = (detail: any) => {
      if (!detail || loading) return;
      const next = String(detail.tab || "");
      if (!next) return;
      const nextParams = detail.params && typeof detail.params === "object" ? detail.params : null;
      const sameParams = (() => {
        try { return JSON.stringify(routeParams ?? null) === JSON.stringify(nextParams); }
        catch { return false; }
      })();
      if (next === String(tab) && sameParams) return;
      if ((next === "x01_play_v3" || next === "x01") &&
          (detail.gameConfig || nextParams?.x01ConfigV3 || nextParams?.config)) {
        setX01ConfigV3((detail.gameConfig || nextParams?.x01ConfigV3 || nextParams?.config) as X01ConfigV3Type);
      }
      setRouteParams(nextParams);
      setTab(next as Tab);
      try {
        document.documentElement.dataset.mscGameplay =
          next === "x01" || next === "x01_play_v3" || next.endsWith("_play") ? "1" : "0";
      } catch {}
    };
    const onPhoneRoute = (event: Event) => {
      const pending = (event as CustomEvent)?.detail;
      if (loading) return;
      delete (window as any).__MSS_SAMSUNG_TV_PENDING_ROUTE__;
      applyPhoneRoute(pending);
    };
    const onPhoneState = (event: Event) => {
      const next = String((event as CustomEvent)?.detail?.sportId || "");
      if (next && next !== String(activeSport)) {
        setActiveSport(next as StartGameId);
        try { setSportCtx?.(next as StartGameId); } catch {}
      }
    };
    window.addEventListener("mss:samsung-tv:apply-phone-route", onPhoneRoute as EventListener);
    window.addEventListener("mss:samsung-tv:apply-phone-state", onPhoneState as EventListener);
    if (!loading) {
      const pending = (window as any).__MSS_SAMSUNG_TV_PENDING_ROUTE__;
      if (pending) {
        delete (window as any).__MSS_SAMSUNG_TV_PENDING_ROUTE__;
        applyPhoneRoute(pending);
      }
    }
    return () => {
      window.removeEventListener("mss:samsung-tv:apply-phone-route", onPhoneRoute as EventListener);
      window.removeEventListener("mss:samsung-tv:apply-phone-state", onPhoneState as EventListener);
    };
  }, [isSamsungTvNativeApp, isSamsungTvLocalStore, loading, tab, routeParams, activeSport, setSportCtx]);

  // Universal pre-game bull-off: opt-in per configuration visit, never affects legacy defaults.
  const [choiceStartOrderMode, setChoiceStartOrderMode] = React.useState<"random" | "alternate" | "manual" | "bull">("alternate");
  const [choiceStartOrderPending, setChoiceStartOrderPending] = React.useState<any>(null);
  const choiceStartOrderBypassRef = React.useRef(false);
  const universalOrderTouchedRef = React.useRef(false);
  const choiceStartOrderCurrentConfig = React.useRef<any>(null);
  choiceStartOrderCurrentConfig.current = x01ConfigV3;
  React.useEffect(() => { universalOrderTouchedRef.current = false; setChoiceStartOrderMode("alternate"); }, [tab]);
  React.useEffect(() => {
    const listener = (event: Event) => {
      const data = (event as CustomEvent<{ mode?: string; touched?: boolean }>).detail;
      if (!data || !['random', 'alternate', 'manual', 'bull'].includes(String(data.mode))) return;
      universalOrderTouchedRef.current = Boolean(data.touched);
      setChoiceStartOrderMode(data.mode as 'random' | 'alternate' | 'manual' | 'bull');
    };
    window.addEventListener('mss:start-order-changed', listener);
    return () => window.removeEventListener('mss:start-order-changed', listener);
  }, []);


  /* Navigation */
  const liveReturnRouteRef = React.useRef<{ tab: Tab; params: any } | null>(null);
  function go(next: Tab, params?: any) {
    const nextName = String(next || '');
    const fromName = String(tab || '');
    if (routeParams?.trainingSection === 'free' && /^(training_x01|training_clock|training_mode|top_10)/.test(fromName)) {
      if (nextName === 'training' && !params) params = { section: 'free' };
      else if (/^(training_x01|training_clock|training_mode|top_10)/.test(nextName)) params = { ...params, trainingSection: 'free' };
    }
    if (routeParams?.challengeReturn === 'training' && /^challenge_/.test(fromName)) {
      if (/^challenge_/.test(nextName)) params = { ...params, challengeReturn: 'training' };
      else if (nextName === 'games') next = 'training';
    }
    const launchingPlay = nextName === 'x01' || nextName === 'x01_play_v3' || nextName.endsWith('_play') || nextName.endsWith('_game') || nextName === 'darts_mode_play';
    const fromConfig = fromName.endsWith('_config') || fromName === 'x01setup' || fromName === 'x01_config_v3' || fromName === 'x01_online_setup' || fromName === 'shanghai' || fromName === 'battle_royale' || fromName === 'killer' || fromName === 'cricket' || fromName === 'training_x01';
    // 2v2 uses its own pre-match setup. No generic order override may alter the
    // resolved team membership or the fixed openers.
    const doublesConfig = nextName === 'x01_play_v3' ? choiceStartOrderCurrentConfig.current : null;
    const doublesLaunch = launchingPlay && fromConfig && !params?.resume && !params?.resumeId && usesFixedDoublesOrder(doublesConfig);
    if (doublesLaunch && !doublesConfig.doublesStartApplied && !choiceStartOrderBypassRef.current) {
      setChoiceStartOrderPending({next,params,doublesConfig,isX01V3:true});
      return;
    }
    // The universal configuration selector is authoritative only when actually used.
    // Do not overwrite existing native configuration defaults or resumed matches.
    if (!doublesLaunch && universalOrderTouchedRef.current && launchingPlay && fromConfig && !params?.resume && !params?.resumeId) {
      params = {
        ...(params || {}),
        startOrderMode: choiceStartOrderMode,
        ...(params?.config ? { config: { ...params.config, startOrderMode: choiceStartOrderMode, serveMode: choiceStartOrderMode } } : {}),
      };
    }
    const configuredMode = universalOrderTouchedRef.current ? choiceStartOrderMode : (nextName === 'x01_play_v3' ? String(choiceStartOrderCurrentConfig.current?.serveMode || choiceStartOrderMode) : String(params?.serveMode || params?.startOrderMode || params?.config?.startOrderMode || choiceStartOrderMode));
    if (!doublesLaunch && !choiceStartOrderBypassRef.current && (configuredMode === 'manual' || configuredMode === 'bull') && launchingPlay && fromConfig && !params?.resume && !params?.resumeId) {
      const source = nextName === 'x01_play_v3' ? choiceStartOrderCurrentConfig.current : (params?.config || params);
      const participants = readStartParticipants(source, (store as any)?.profiles || []);
      if (participants.length > 1) {
        setChoiceStartOrderPending({ next, params, participants, mode: configuredMode, isX01V3: nextName === 'x01_play_v3', tickerHints: [fromName, nextName, String((params as any)?.mode || ''), String((params as any)?.config?.mode || ''), String((source as any)?.mode || ''), String((source as any)?.tickerId || ''), String((source as any)?.id || '')].filter(Boolean) });
        return;
      }
      // Never guess an order or silently replace the participant selection.
      setChoiceStartOrderPending({ next, params, participants: [], mode: configuredMode, isX01V3: nextName === 'x01_play_v3', error: true });
      return;
    }
    if (next === "kids" || tab === "kids") { commitGo(next, params); return; }
    const intercepted = interceptMonetizedNavigation({
      fromTab: String(tab || ""),
      fromParams: routeParams,
      toTab: String(next || ""),
      toParams: params,
      navigate: () => commitGo(next, params),
    });
    if (intercepted) return;
    commitGo(next, params);
  }

  const firstUserGuideOpenedRef = React.useRef(false);
  React.useEffect(() => {
    if (loading || showSplash || firstUserGuideOpenedRef.current) return;
    if (!online?.ready || online.status !== "signed_in") return;
    if (AUTH_FIRST_GUIDE_EXCLUDED_TABS.has(tab as any)) return;

    const user = (online as any)?.user || (online as any)?.session?.user || null;
    const userId = String(user?.id || (online as any)?.userId || "").trim();
    const key = userId ? `msc_user_guide_seen_v1:${userId}` : "msc_user_guide_seen_v1";
    try {
      if (localStorage.getItem(key) === "1") return;
    } catch {}

    firstUserGuideOpenedRef.current = true;
    commitGo("user_guide", { source: "first_login", userId });
  }, [loading, showSplash, online?.ready, online?.status, tab]);

  function commitGo(next: Tab, params?: any) {
    // Explicit discipline from GameSelect / precision menu: synchronize before routing.
    const requestedSport = params?.precisionSport;
    // Bowling has local scoring only. Normalize obsolete menu/deep-link routes without touching account services.
    if (isPrecisionSport(requestedSport || activeSport)) {
      if (["online","friends","online_clubs"].includes(next)) { next="home"; params={precisionSport:requestedSport || activeSport}; }
      if (["tournament_list","tournament_create","tournament_compose_teams","tournament_view","tournament_match_play"].includes(next)) { next="tournaments"; params={precisionSport:requestedSport || activeSport}; }
    }
    if (isPrecisionSport(requestedSport) && (!isAndroidStoreV1Runtime() || isAndroidStoreV1SportAllowed(requestedSport))) {
      setActiveSport(requestedSport);
      setSportCtx?.(requestedSport);
    }
    if (next === "live" && tab !== "live") liveReturnRouteRef.current = { tab, params: routeParams };
    const nextParams = mergeOnlineRouteContext(routeParams, next, params);

    // Écrans peut être ouvert depuis Réglages, Jeux, Stats, etc. On mémorise la
    // vraie page précédente pour que son BackDot revienne exactement au point de départ.
    if (next === "cast_host" && tab !== "cast_host") {
      try {
        window.sessionStorage.setItem("dc_screens_return_tab_v1", String(tab || "settings"));
        window.sessionStorage.setItem("dc_screens_return_params_v1", JSON.stringify(routeParams ?? null));
      } catch {}
    }

    // PERF V68: publish the actual navigation state first. Diagnostics are
    // bookkeeping and must never sit in front of the visible route change.
    const navPerfStartedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    try {
      (window as any).__mscActiveTab = String(next || "");
      document.documentElement.dataset.mscGameplay = isGameplayRouteName(next) ? "1" : "0";
      document.documentElement.dataset.mscNavigating = "1";
      // SAFE V14: diagnostic evidence only. Do not defer or cancel background
      // statistics work from the navigation path.
      recordFreezeNavigation(String(tab || ""), String(next || ""), { source: "App.commitGo" });
    } catch {}
    const commitRouteState = () => {
      setRouteParams(nextParams ?? null);
      setTab(next);
    };
    // P0 V10 NAVIGATION: une navigation est une interaction urgente.
    // startTransition gardait parfois l'ancien écran affiché pendant le chargement
    // d'une page lazy sur Android, ce qui donnait l'impression d'un tap ignoré / freeze.
    // On commit la route immédiatement ; Suspense peut afficher son fallback tout de suite.
    commitRouteState();

    // Samsung TV FULL APP : le shell réutilise les vraies routes/composants de
    // l'application. On publie donc la navigation réelle au conteneur TV au lieu
    // de maintenir un second menu parallèle.
    if (isSamsungTvNativeApp) {
      try {
        window.dispatchEvent(new CustomEvent("mss:samsung-tv:navigation", {
          detail: { tab: String(next || ""), params: nextParams ?? null, at: Date.now() },
        }));
      } catch {}
    }

    // Deux frames = nouvel écran engagé dans le pipeline de rendu. On libère alors
    // les effets visuels temporairement mis en pause et on garde une mesure de
    // diagnostic uniquement quand le mode diag est activé.
    try {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          try { delete document.documentElement.dataset.mscNavigating; } catch {}
          const durationMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - navPerfStartedAt;
          if (durationMs >= 80) runtimeDiag("nav:first-paint:slow", { fromTab: String(tab || ""), toTab: String(next || ""), durationMs: Math.round(durationMs * 10) / 10 });
        });
      });
    } catch {
      try { delete document.documentElement.dataset.mscNavigating; } catch {}
    }

    // Le suivi diagnostic ne doit jamais être dans le même task que le clic de
    // navigation : React peut alors peindre le nouvel écran avant le bookkeeping.
    const navFromTab = tab;
    const scheduleNavBookkeeping = () => {
      try {
        profilesDiagLog("nav-go", { fromTab: navFromTab, toTab: next, params: nextParams ?? null });
        const nextRoute = String(window.location.hash || `#/go:${next}`);
        trackRoute(nextRoute);
        crashGuardTrackRoute(nextRoute);
      } catch {}
    };
    if (typeof window !== "undefined") {
      window.setTimeout(scheduleNavBookkeeping, 0);
    } else {
      scheduleNavBookkeeping();
    }

    if (
      next === "auth_callback" ||
      next === "auth_reset" ||
      next === "auth_forgot" ||
      next === "auth_v7_login" ||
      next === "auth_v7_signup" ||
      next === "account_start"
    ) {
      setShowSplash(false);
    }

    try {
      if (next === "auth_callback") window.location.hash = "#/auth/callback";
      else if (next === "auth_reset") window.location.hash = "#/auth/reset";
      else if (next === "auth_forgot") window.location.hash = "#/auth/forgot";
      else if (next === "auth_v7_login") window.location.hash = "#/auth/login";
      else if (next === "auth_v7_signup") window.location.hash = "#/auth/signup";
      else if (next === "account_start") window.location.hash = "#/account/start";
      else if (next === "online") window.location.hash = "#/online";
      else if (next === "organizations") window.location.hash = "#/organizations";
      else if (["organization_home", "organization_more", "organization_calendar", "organization_members", "organization_teams", "organization_competitions", "organization_stats", "organization_communication", "organization_federations", "organization_venue", "organization_admin"].includes(String(next))) {
        const sectionMap: Record<string, string> = {
          organization_home: "home",
          organization_more: "more",
          organization_calendar: "agenda",
          organization_members: "members",
          organization_teams: "teams",
          organization_competitions: "competitions",
          organization_stats: "stats",
          organization_communication: "communication",
          organization_federations: "federations",
          organization_venue: "venue",
          organization_admin: "admin",
        };
        const organizationId = String(params?.organizationId || activeOrganizationId || "");
        const suffix = organizationId ? `?id=${encodeURIComponent(organizationId)}` : "";
        window.location.hash = `#/organization/${sectionMap[String(next)] || "home"}${suffix}`;
      }
      else if (next === "messages") window.location.hash = "#/messages";
      else if (next === "live") window.location.hash = "#/live";
      else if (next === "spectator") window.location.hash = "#/spectator";
      else if (next === "cast_host") {
        const screenTab = String(params?.screenTab || "").toLowerCase();
        window.location.hash = screenTab === "viewer" || screenTab === "settings" || screenTab === "cast" ? `#/cast/${screenTab}` : "#/cast";
      }
      else if (next === "cast_join") window.location.hash = "#/cast/join";
      else if (next === "cast_room") window.location.hash = `#/cast/${params?.roomId || routeParams?.roomId || ""}`;
      else if (next === "viewer_host") window.location.hash = "#/viewer";
      else if (next === "viewer_join") window.location.hash = "#/viewer/join";
      else if (next === "viewer_display") window.location.hash = `#/viewer/${params?.sessionId || routeParams?.sessionId || ""}`;
      else if (next === "x01_device_camera") window.location.hash = `#/x01-device/${params?.sessionId || routeParams?.sessionId || ""}`;
      else if (next === "closest_center_device_camera") window.location.hash = `#/closest-center-device/${params?.sessionId || routeParams?.sessionId || ""}`;
      else {
        const h = String(window.location.hash || "");
        if (
          h.startsWith("#/auth/") ||
          h.startsWith("#/online") ||
          h.startsWith("#/messages") ||
          h.startsWith("#/live") ||
          h.startsWith("#/spectator") ||
          h.startsWith("#/cast") ||
          h.startsWith("#/viewer") ||
          h.startsWith("#/x01-device")
        )
          window.location.hash = "#/";
      }
    } catch {}
  }

  // Samsung TV / Viewer interactif : publie la navigation du téléphone et
  // accepte les commandes de navigation envoyées par la télécommande TV.
  const viewerBridgeProps: React.ComponentProps<typeof ViewerInteractiveBridgeHost> = {
    tab: String(tab || ""),
    routeParams,
    gameConfig: tab === "x01_play_v3" ? x01ConfigV3 : (routeParams?.config ?? routeParams?.cfg ?? null),
    go: (next, params) => go(next as Tab, params),
    store,
    setActiveProfile: (profileId) => {
      update((s) => ({ ...s, activeProfileId: profileId }));
    },
    createProfile: ({ name }) => {
      const cleanName = String(name || "").trim().replace(/\s+/g, " ").slice(0, 22);
      if (!cleanName) return;
      const id = globalThis.crypto?.randomUUID?.() || `tv-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const now = Date.now();
      update((s: any) => {
        const profiles = Array.isArray(s?.profiles) ? s.profiles : [];
        const profile = { id, name: cleanName, avatarDataUrl: null, avatarUpdatedAt: now, createdAt: now, source: "samsung-tv" };
        return { ...s, profiles: [...profiles, profile], activeProfileId: s?.activeProfileId || id };
      });
    },
    updateProfile: (profileId, patch) => {
      const id = String(profileId || "");
      const cleanName = String(patch?.name || "").trim().replace(/\s+/g, " ").slice(0, 22);
      if (!id || !cleanName) return;
      update((s: any) => ({
        ...s,
        profiles: (Array.isArray(s?.profiles) ? s.profiles : []).map((profile: any) => String(profile?.id || "") === id ? { ...profile, name: cleanName, updatedAt: Date.now() } : profile),
      }));
    },
    deleteProfile: (profileId) => {
      const id = String(profileId || "");
      if (!id) return;
      rememberProfileDeletions(getStorageUser(), { [id]: Date.now() });
      update((s: any) => {
        const profiles = (Array.isArray(s?.profiles) ? s.profiles : []).filter((profile: any) => String(profile?.id || "") !== id);
        const activeProfileId = String(s?.activeProfileId || "") === id ? (profiles[0]?.id || null) : (s?.activeProfileId ?? null);
        return { ...s, profiles, activeProfileId };
      });
    },
    updateSetting: (key, value) => {
      update((s) => ({
        ...s,
        settings: { ...(s.settings as any), [key]: value } as any,
      }));
    },
    startX01: (payload) => {
      const requestedIds = Array.isArray(payload?.playerIds)
        ? payload.playerIds.map((id: any) => String(id || "")).filter(Boolean)
        : [];
      const pool = Array.isArray(store.profiles) ? store.profiles : [];
      const selectedProfiles = requestedIds
        .map((id: string) => pool.find((profile: any) => String(profile?.id || "") === id))
        .filter(Boolean) as any[];
      const fallbackProfile =
        pool.find((profile: any) => String(profile?.id || "") === String(store.activeProfileId || "")) ||
        pool[0] ||
        null;
      const profiles = selectedProfiles.length ? selectedProfiles : (fallbackProfile ? [fallbackProfile] : []);
      if (!profiles.length) {
        go("profiles", { view: "me", autoCreate: true });
        return;
      }

      const startScoreRaw = Number(payload?.startScore || 501);
      const startScore = ([301, 501, 701, 901] as const).includes(startScoreRaw as any)
        ? (startScoreRaw as 301 | 501 | 701 | 901)
        : 501;
      const outMode = ["single", "double", "master"].includes(String(payload?.outMode || ""))
        ? String(payload.outMode)
        : "double";
      const inMode = ["single", "double", "master"].includes(String(payload?.inMode || ""))
        ? String(payload.inMode)
        : "single";

      const cfg: X01ConfigV3Type = {
        startScore,
        inMode: inMode as any,
        outMode: outMode as any,
        gameMode: profiles.length > 1 ? "multi" : "solo",
        players: profiles.map((profile: any) => ({
          id: String(profile.id),
          name: String(profile.name || "Joueur"),
          avatar: profile.avatarCastAssetId || profile.avatarThumbAssetId || profile.avatarUrl || profile.avatarDataUrl || undefined,
          dartSetId: profile.favoriteDartSetId ?? null,
        })),
        teams: null,
        legsPerSet: Math.max(1, Number(payload?.legsPerSet || 1)),
        setsToWin: Math.max(1, Number(payload?.setsToWin || 1)),
        x01StartScore: startScore,
        x01Variant: profiles.length > 2 ? "multi" : profiles.length === 2 ? "duo" : "solo",
        serveMode: payload?.serveMode === "random" ? "random" : "alternate",
        scoringSource: "manual",
        createdAt: Date.now(),
      };

      setX01ConfigV3(cfg);
      go("x01_play_v3", { fresh: Date.now(), source: "samsung-tv" });
    },
  };

  /* centralized update */
  function update(mut: (s: Store) => Store) {
    setStore((s) => {
      const next = mut({ ...s });
      // ✅ FINAL NAS FIX: toute mutation globale doit être éligible à une
      // persistance locale avant un push NAS manuel.
      try { scheduleStorePersist(next as any); } catch {}
      return next;
    });
  }

  // Les cartes se débloquent pour le profil actif, peu importe l'écran.
  // Réconciliation monotone des déblocages (jamais d'écrasement d'un état restauré).
  const persistGlobalCollectibleUnlocks = React.useCallback((profileId: string, unlocks: any) => {
    if (!profileId || !unlocks || !Object.keys(unlocks).length) return;
    update((previous: any) => {
      const profiles = Array.isArray(previous?.profiles) ? previous.profiles : [];
      let changed = false;
      const nextProfiles = profiles.map((profile: any) => {
        if (String(profile?.id || "") !== profileId) return profile;
        const stored = profile?.collectibleCards?.unlocks || {};
        const nextUnlocks = { ...unlocks, ...stored }; // les données déjà persistées sont prioritaires
        if (!Object.keys(nextUnlocks).some((key) => !stored[key])) return profile;
        changed = true;
        return {
          ...profile,
          collectibleCards: {
            ...(profile?.collectibleCards || {}), version: 1,
            unlocks: nextUnlocks, updatedAt: Date.now(),
          },
        };
      });
      return changed ? { ...previous, profiles: nextProfiles } : previous;
    });
  }, [scheduleStorePersist, setStore]);

  // ✅ IMPORTANT: expose go globalement + store “vivant”


  // ============================================================
  // ✅ USER-SCOPED LOCAL STORE RELOAD
  // - Recharger le store namespacé quand le user online change
  // - Réarmer l'hydratation cloud pour ce user
  // - Évite mélange entre comptes + permet restore cross-device
  // ============================================================
  React.useEffect(() => {
    let cancelled = false;

    if (isSamsungTvNativeApp) return;
    if (loading) return;
    if (!online?.ready) return;

    const uid = String(
      (online as any)?.user?.user_metadata?.supabase_user_id ||
      (online as any)?.user?.id ||
      ""
    ).trim();
    if (cloudHydratedUserRef.current === uid) return;

    const nextScope = uid || null;
    if (bootStoreLoadedRef.current && loadedStoreScopeRef.current === nextScope) {
      cloudHydratedUserRef.current = uid;
      return;
    }

    const previousScope = loadedStoreScopeRef.current;
    const accountChanged = bootStoreLoadedRef.current && previousScope !== nextScope;

    cloudHydratedUserRef.current = uid;
    loadedStoreScopeRef.current = nextScope;
    bootStoreLoadedRef.current = false;

    try { setStorageUser(nextScope); } catch {}
    // Sépare immédiatement les sources statistiques legacy encore en localStorage
    // avant que le nouveau compte puisse afficher un KPI de l'ancien compte.
    try { if (uid) prepareAccountOwnedLocalNamespaces(uid); } catch {}
    logProfileStabilityAudit("storage-scope-reload-start", store, { source: "auth-scope-reload", previousScope, nextScope, accountChanged });
    setCloudHydrated(false);
    setCloudCanSync(false);
    // Ne jamais laisser les données visuelles de l'ancien compte pendant que le
    // nouveau namespace IndexedDB est en train d'être lu.
    if (accountChanged) setStore({ ...initialStore });

    (async () => {
      try {
        const saved = await loadStore<Store>();
        if (cancelled) return;

        const loaded: Store = saved
          ? {
              ...initialStore,
              ...saved,
              profiles: saved.profiles ?? [],
              friends: saved.friends ?? [],
              history: saved.history ?? [],
              dartSets: (saved as any).dartSets ?? getAllDartSets(),
            }
          : { ...initialStore };

        // V16 : réconcilier COMPTE -> MON PROFIL AVANT le premier paint du
        // nouveau scope. Cela supprime la fenêtre où Profiles/Home pouvaient
        // voir deux activeProfileId différents et choisir chacun un ancien alias.
        const liveAuthUser = (online as any)?.user || null;
        const next: Store = uid && liveAuthUser
          ? ensureLocalProfileForOnlineUser(loaded as any, liveAuthUser as any, (online as any)?.profile ?? null) as Store
          : loaded;

        logProfileStabilityAudit("storage-scope-reload-loaded", next, { source: "auth-scope-reload", scope: nextScope });
        setStore(next);

        // V18 — la réconciliation COMPTE -> MON PROFIL ne peut plus rester
        // uniquement en RAM. L'audit a montré qu'après chaque redémarrage le
        // boot relisait encore le snapshot pré-bridge (61 profils / ancien avatar),
        // puis le bridge le réparait à 59 profils. On verrouille immédiatement
        // le store canonique du scope courant afin que le prochain boot démarre
        // directement sur le même profil/avatar, sans flash ni retour arrière.
        if (next !== loaded) {
          try {
            await saveStore(next as Store);
          } catch (persistError) {
            console.warn("[auth-store] canonical reconciliation persist skipped", persistError);
          }
        }

        // MEDIA FAILOVER : réhydrate en arrière-plan les pixels depuis IndexedDB,
        // cache navigateur puis R2 direct, sans attendre le NAS.
        void hydrateStoreUserMedia(next).then(({ store: hydrated, changed }) => {
          if (cancelled || !changed) return;
          logProfileStabilityAudit("media-hydration-finished", undefined, { source: "auth-scope-reload", snapshotProfile: profileStabilityFingerprint((hydrated as any)?.profiles?.find((p: any) => String(p?.id || "") === String((hydrated as any)?.activeProfileId || ""))) });
          setStore((live) => {
            const merged = mergeHydratedMediaFallbacksIntoLiveStore(live as Store, hydrated as Store);
            logProfileStabilityAudit("media-hydration-merged-nondestructive", merged, { source: "auth-scope-reload" });
            return merged;
          });
          // IMPORTANT : ne pas appeler replaceAllDartSets() avec le snapshot
          // asynchrone hydraté. Cette opération déclenchait un flush global et
          // pouvait persister un vieux profil/anciennes stats quelques secondes
          // après un changement d'avatar.
        }).catch((error) => {
          logProfileStabilityAudit("media-hydration-error", undefined, { source: "auth-scope-reload", error: String((error as any)?.message || error) });
        });
        bootStoreLoadedRef.current = true;
      } catch (e) {
        console.warn("[auth-store] reload failed", e);
        if (!cancelled) {
          setStore({ ...initialStore });
          bootStoreLoadedRef.current = true;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loading, online?.ready, (online as any)?.user?.id]);

  // ============================================================
  // MULTISPORT HISTORY AUTHORITY W2
  // History V4 remains authoritative even with no signed-in account. The bridge
  // waits for the current IndexedDB scope to be loaded, then derives the old
  // per-sport localStorage caches from that scope. On login/logout the effect is
  // recreated against the new account/local scope, never in parallel.
  // ============================================================
  React.useEffect(() => {
    if (isSamsungTvNativeApp || loading || !online?.ready) return;

    let cancelled = false;
    let cleanupAuthority: (() => void) | null = null;
    let waitTimer: number | null = null;

    const startWhenScopeReady = () => {
      if (cancelled) return;
      if (!bootStoreLoadedRef.current) {
        waitTimer = window.setTimeout(startWhenScopeReady, 180);
        return;
      }
      const scopeId = String(loadedStoreScopeRef.current || getStorageUser() || "local").trim() || "local";
      cleanupAuthority = installMultisportHistoryAuthorityBridge(scopeId);
    };

    startWhenScopeReady();
    return () => {
      cancelled = true;
      if (waitTimer != null) window.clearTimeout(waitTimer);
      waitTimer = null;
      try { cleanupAuthority?.(); } catch {}
      cleanupAuthority = null;
    };
  }, [isSamsungTvNativeApp, loading, online?.ready, (online as any)?.user?.id]);

  // ============================================================
  // ACCOUNT OWNED DATA SYNC V118
  // Profils locaux / Galerie / BOTS CPU / Teams / workspace orga / Stats.
  // Le service démarre seulement APRÈS le chargement du namespace IndexedDB
  // correspondant au vrai auth.uid(), afin de ne jamais pousser les données
  // de l'ancien compte vers le nouveau.
  // ============================================================
  React.useEffect(() => {
    if (isSamsungTvNativeApp || loading || !online?.ready) return;
    const uid = String(
      (online as any)?.user?.user_metadata?.supabase_user_id ||
      (online as any)?.user?.id ||
      ""
    ).trim();
    if (!uid) return;

    let cancelled = false;
    let cleanupSync: (() => void) | null = null;
    let waitTimer: number | null = null;

    const isAccountProfile = (profile: any) => {
      if (profile?.id && profile.id === getBoundAccountProfileId(uid)) return true;
      const pi = profile?.privateInfo || {};
      const ids = [
        profile?.id, profile?.onlineUserId, profile?.online_user_id, profile?.accountUserId, profile?.account_user_id,
        profile?.supabaseUserId, profile?.userId, profile?.user_id,
        pi?.onlineUserId, pi?.online_user_id, pi?.accountUserId, pi?.account_user_id, pi?.supabaseUserId, pi?.userId, pi?.user_id,
      ].map((value: any) => String(value || "").trim()).filter(Boolean);
      return ids.includes(uid);
    };

    const startWhenScopeReady = () => {
      if (cancelled) return;
      if (!bootStoreLoadedRef.current || loadedStoreScopeRef.current !== uid) {
        waitTimer = window.setTimeout(startWhenScopeReady, 180);
        return;
      }

      cleanupSync = startAccountOwnedDataSync({
        userId: uid,
        getProfiles: () => {
          const live = (window as any)?.__appStore?.store || store;
          return Array.isArray((live as any)?.profiles) ? (live as any).profiles : [];
        },
        applyLocalProfiles: async (incoming) => {
          if (cancelled || getStorageUser() !== uid) return;
          const safeIncoming = Array.isArray(incoming) ? incoming.filter((profile: any) => !isAccountProfile(profile)) : [];
          // Reconcile against the live React state AFTER asynchronous media hydration.
          flushSync(() => setStore((live) => {
            const current = Array.isArray(live.profiles) ? live.profiles : [];
            // Le profil COMPTE reste exclusivement piloté par public.profiles.
            const accountProfiles = current.filter(isAccountProfile);
            const profiles = [...accountProfiles, ...reconcileLocalProfiles(
              current.filter(p => !isAccountProfile(p)), safeIncoming, readProfileDeletions(uid), true,
            )];
            const activeProfileId = profiles.some(p => p.id === live.activeProfileId) ? live.activeProfileId : profiles[0]?.id ?? null;
            const next = { ...live, profiles, activeProfileId } as Store;
            scheduleStorePersist(next);
            return next;
          }));
        },
      });
    };

    startWhenScopeReady();
    return () => {
      cancelled = true;
      if (waitTimer != null) window.clearTimeout(waitTimer);
      waitTimer = null;
      try { cleanupSync?.(); } catch {}
      cleanupSync = null;
    };
  }, [isSamsungTvNativeApp, loading, online?.ready, (online as any)?.user?.id, scheduleStorePersist]);

  React.useEffect(() => {
    try {
      (window as any).__appGo = go;
      (window as any).__appStore = (window as any).__appStore || {};
      (window as any).__appStore.go = go;
      (window as any).__appStore.store = store;
      (window as any).__appStore.tab = tab;
      (window as any).__appStore.update = update;
      (window as any).__getRuntimeStoreSnapshot = () => (window as any).__appStore?.store || store;

      // ✅ NAS manual sync bridge:
      // Les boutons Réglages vivent hors du cycle normal des pages. Ils doivent
      // pouvoir forcer l'écriture du dernier store React avant un push NAS et
      // remplacer immédiatement le store React après un pull NAS.
      (window as any).__isStorePersistInFlight = () => !!persistStoreInFlightRef.current;
      (window as any).__flushLocalStoreNow = async (reason = "manual") => {
        return await flushPendingStorePersist(String(reason || "manual"));
      };
      (window as any).__replaceLocalStoreNow = async (nextStore: any, reason = "replace-local-store") => {
        if (!nextStore || typeof nextStore !== "object") return false;
        const normalized: Store = {
          ...initialStore,
          ...(nextStore as any),
          profiles: (() => {
            const incoming = Array.isArray((nextStore as any).profiles) ? (nextStore as any).profiles : [];
            if (incoming.length > 0) return incoming;
            const cached = getCachedLocalProfilesForSafety();
            return cached?.profiles?.length ? cached.profiles : [];
          })(),
          friends: Array.isArray((nextStore as any).friends) ? (nextStore as any).friends : [],
          history: Array.isArray((nextStore as any).history) ? (nextStore as any).history : [],
          dartSets: Array.isArray((nextStore as any).dartSets) ? (nextStore as any).dartSets : getAllDartSets(),
        } as any;

        pendingStorePersistRef.current = normalized;
        lastScheduledStoreRef.current = normalized;
        setStore(normalized);
        await flushPendingStorePersist(String(reason || "replace-local-store"));
        try {
          if (Array.isArray((normalized as any).dartSets)) replaceAllDartSets((normalized as any).dartSets);
        } catch {}
        try { window.dispatchEvent(new Event("dc-store-updated")); } catch {}
        try { window.dispatchEvent(new Event("dc-dartsets-updated")); } catch {}
        return true;
      };
    } catch {}
  }, [store, tab, flushPendingStorePersist]);

  /* Load store from IDB at boot + gate */
  React.useEffect(() => {
    let mounted = true;
    bootStoreLoadedRef.current = false;
    loadedStoreScopeRef.current = getStorageUser();

    // En mode mirror, le téléphone injecte profils/réglages et route.
    // En mode TV autonome, on poursuit le boot normal IndexedDB/localStorage afin
    // de retrouver exactement les données et menus natifs de l'application.
    if (isSamsungTvNativeApp && samsungTvNativeBoot && !isSamsungTvLocalStore) {
      const tvProfiles = Array.isArray(samsungTvNativeBoot.profiles)
        ? samsungTvNativeBoot.profiles.map((profile: any) => ({
            id: String(profile?.id || ""),
            name: String(profile?.name || "Joueur"),
            avatarDataUrl: typeof profile?.avatar === "string" && profile.avatar.startsWith("data:") ? profile.avatar : null,
            avatarUrl: typeof profile?.avatar === "string" && !profile.avatar.startsWith("data:") ? profile.avatar : undefined,
            countryCode: String(profile?.countryCode || ""),
            stats: profile?.stats && typeof profile.stats === "object" ? profile.stats : undefined,
            source: "samsung-tv",
          }))
        : [];
      const seeded = {
        ...initialStore,
        profiles: tvProfiles,
        activeProfileId: samsungTvNativeBoot.activeProfileId || tvProfiles[0]?.id || null,
        settings: { ...(initialStore.settings as any), ...(samsungTvNativeBoot.settings || {}) } as any,
      } as Store;
      setStore(seeded);
      setRouteParams(samsungTvNativeBoot.params ?? null);
      setTab(String(samsungTvNativeBoot.tab || "gameSelect") as Tab);
      if (samsungTvNativeBoot.sportId) {
        const nextSport = samsungTvNativeBoot.sportId as StartGameId;
        setActiveSport(nextSport);
        try { setSportCtx?.(nextSport); } catch {}
      }
      bootStoreLoadedRef.current = true;
      setCloudHydrated(true);
      setCloudCanSync(false);
      setLoading(false);
      return () => { mounted = false; };
    }

    (async () => {
      try {
        const saved = await loadStore<Store>();

        let base: Store;
        if (saved) {
          base = {
            ...initialStore,
            ...saved,
            profiles: saved.profiles ?? [],
            friends: saved.friends ?? [],
            history: saved.history ?? [],
            dartSets: (saved as any).dartSets ?? getAllDartSets(),
          };
        } else {
          base = { ...initialStore };
        }

        // V18 — FAST CANONICAL BOOT. La session compte sauvegardée est disponible
        // avant que useAuthOnline termine sa restauration asynchrone. On l'utilise
        // uniquement pour réconcilier le store local déjà chargé : aucune requête
        // réseau, aucun cloud restore. Cela évite le premier paint sur un vieux
        // profil technique / ancien avatar avant que l'effet auth fasse la même
        // réparation quelques centaines de ms plus tard.
        try {
          const cachedAuth: any = (onlineApi as any)?.loadAuthFromLS?.() || null;
          const cachedRawUser: any = cachedAuth?.user || null;
          const cachedUid = String(
            cachedAuth?.supabaseUserId ||
            cachedRawUser?.user_metadata?.supabase_user_id ||
            cachedRawUser?.id ||
            ""
          ).trim();
          const storageUid = String(getStorageUser() || "").trim();
          if (cachedUid && cachedRawUser && (!storageUid || storageUid === cachedUid)) {
            const cachedUser = {
              ...cachedRawUser,
              id: cachedUid,
              user_metadata: {
                ...(cachedRawUser?.user_metadata || {}),
                supabase_user_id: cachedUid,
              },
            };
            const beforeCanonicalBoot = base;
            base = ensureLocalProfileForOnlineUser(base as any, cachedUser as any, cachedAuth?.profile ?? null) as Store;
            if (base !== beforeCanonicalBoot) {
              try { await saveStore(base); } catch {}
            }
          }
        } catch (bootCanonicalError) {
          console.warn("[boot-store] cached account reconciliation skipped", bootCanonicalError);
        }

        if (mounted) {
          logProfileStabilityAudit("boot-store-loaded", base, { source: "boot" });
          setStore((prev) => ({
            ...base,
            profiles: mergeProfilesSafe(prev.profiles ?? [], base.profiles ?? []),
          }));

          void hydrateStoreUserMedia(base).then(({ store: hydrated, changed }) => {
            if (!mounted || !changed) return;
            setStore((live) => {
              const merged = mergeHydratedMediaFallbacksIntoLiveStore(live as Store, hydrated as Store);
              logProfileStabilityAudit("media-hydration-merged-nondestructive", merged, { source: "boot" });
              return merged;
            });
          }).catch((error) => {
            logProfileStabilityAudit("media-hydration-error", undefined, { source: "boot", error: String((error as any)?.message || error) });
          });

          const hasProfiles = (base.profiles ?? []).length > 0;
          const hasActive = !!base.activeProfileId;

          const h = String(window.location.hash || "");
          const isAuthFlow =
           h.startsWith("#/welcome") ||
           h.startsWith("#/auth/callback") ||
           h.startsWith("#/auth/reset") ||
           h.startsWith("#/auth/forgot") ||
           h.startsWith("#/auth/login") ||
           h.startsWith("#/auth/signup") ||
           h.startsWith("#/account/start") ||
           isStandalonePublicHash(h);

          if (!isAuthFlow && !isThemePreviewFrame) {
            if (isSamsungTvLocalStore) {
              // TV autonome : accès immédiat au vrai sélecteur SPORTS de l'app,
              // même avant la création du premier profil. Les profils pourront
              // ensuite être créés directement depuis la TV.
              setRouteParams(null);
              setTab("gameSelect");
            } else if (!hasProfiles || !hasActive) {
              setRouteParams(null);
              setTab("account_start");
            } else {
              // ✅ DEFAULT START : GameSelect DOIT TOUJOURS s'afficher après l'intro
              setRouteParams(null);
              setTab("gameSelect");
            }
          }
        }
      } catch {
        if (mounted) {
          setStore(initialStore);
          if (!isStandalonePublicHash(String(window.location.hash || "")) && !isThemePreviewFrame) {
            setRouteParams(null);
            setTab(isSamsungTvLocalStore ? "gameSelect" : "account_start");
          }
        }
      } finally {
        bootStoreLoadedRef.current = true;
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // ============================================================
  // LocalStorage DC hook + marquage dirty NAS manuel
  // ============================================================
  React.useEffect(() => {
    installLocalStorageDcHook();
    const markDirty = () => {
      try {
        markNasSyncDirty("local_change");
      } catch {}
    };
    window.addEventListener("dc:nas-sync-dirty", markDirty as EventListener);
    return () => {
      window.removeEventListener("dc:nas-sync-dirty", markDirty as EventListener);
    };
  }, []);

  // ============================================================
  // GLOBAL MANUAL NAS MARKER (used by Profiles / Bots / DartSets)
  // ============================================================
  React.useEffect(() => {
    const handler = async (_reason?: string) => {
      try {
        const reason = String(_reason || "manual");
        markNasSyncDirty(reason);
        pushNasSyncDirtyReason(reason);
        console.log("[nas-sync] manual dirty mark", { reason, tab });
      } catch (e) {
        console.warn("[nas-sync] manual dirty mark failed", e);
      }
    };
    try { (window as any).__flushCloudNow = handler; } catch {}
    return () => {
      try { if ((window as any).__flushCloudNow === handler) delete (window as any).__flushCloudNow; } catch {}
    };
  }, [tab]);

  // ============================================================
  // ✅ CLOUD HYDRATE (source unique)
  // ============================================================
  React.useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (loading) return;
      if (!online?.ready) return;
      if (online.status !== "signed_in") return;
      if (cloudHydrated) return;

      // ✅ SYNC MANUEL STRICT:
      // On ne fait plus de /sync/pull ni de seed automatique au démarrage.
      // L'application démarre/localise immédiatement; la page Réglages déclenche
      // explicitement "Synchroniser le compte sur NAS" ou "Recharger depuis le NAS".
      if (!cancelled) {
        setCloudCanSync(true);
        setCloudHydrated(true);
      }
      return;

      const uid = String((online as any)?.user?.id || "").trim();
      const hasLocalData = hasMeaningfulLocalCloudData;

      try {
        // ✅ Si l'écran de login/signup vient déjà de restaurer le snapshot complet,
        // on évite un 2e pull immédiat qui peut timeout/CORS et relancer un état partiel.
        const restoredUid = String(localStorage.getItem("dc_cloud_restore_done_uid") || "").trim();
        if (uid && restoredUid === uid && hasLocalData) {
          if (!cancelled) {
            setCloudCanSync(true);
            setCloudHydrated(true);
          }
          try { localStorage.removeItem("dc_cloud_restore_done_uid"); } catch {}
          return;
        }

        const res: any = await onlineApi.pullStoreSnapshot();

        if (res?.status === "ok") {
          const payload = (res as any)?.payload ?? null;

          if (payload && typeof payload === "object" && (payload as any)._v === 2) {
            try {
              await importCloudSnapshot(payload as any, { mode: "replace" });
              const restored = await loadStore<Store>();
              const restoredWithMedia = restored ? await hydrateStoreMediaUrls(restored as any).catch(() => restored as any) : null;
              const next: Store = restoredWithMedia
                ? {
                    ...initialStore,
                    ...restoredWithMedia,
                    profiles: (restoredWithMedia as any).profiles ?? [],
                    friends: (restoredWithMedia as any).friends ?? [],
                    history: (restoredWithMedia as any).history ?? [],
                    dartSets: (restoredWithMedia as any).dartSets ?? getAllDartSets(),
                  }
                : { ...initialStore };

              if (!cancelled) {
                setStore((prev) => ({
                  ...next,
                  profiles: mergeProfilesSafe(prev.profiles ?? [], next.profiles ?? []),
                  activeProfileId: next.activeProfileId ?? prev.activeProfileId ?? null,
                }));
                setCloudCanSync(true);
                setCloudHydrated(true);
              }
              return;
            } catch (e) {
              console.warn("[cloud] full snapshot import failed", e);
            }
          }

          const cloudStore = payload?.store ?? payload?.idb?.store ?? payload ?? null;

          const isCloudEmpty = (() => {
            if (!cloudStore) return true;
            if (typeof cloudStore !== "object") return false;
            try {
              const keys = Object.keys(cloudStore as any);
              if (keys.length === 0) return true;
              const cs: any = cloudStore as any;
              const hasProfiles = Array.isArray(cs.profiles) && cs.profiles.length > 0;
              const hasHistory = Array.isArray(cs.history) && cs.history.length > 0;
              const hasFriends = Array.isArray(cs.friends) && cs.friends.length > 0;
              const hasDartSets = Array.isArray(cs.dartSets) && cs.dartSets.length > 0;
              const hasActive = !!cs.activeProfileId;
              return !(hasProfiles || hasHistory || hasFriends || hasDartSets || hasActive);
            } catch {
              return false;
            }
          })();

          if (isCloudEmpty && hasLocalData) {
            try {
              const cloudSeed = await exportCloudSnapshot();
              await onlineApi.pushStoreSnapshot(cloudSeed as any, (cloudSeed as any)?.v ?? 8);
              console.log("[cloud] cloud empty -> seeded from local");
            } catch (e) {
              console.warn("[cloud] seed from local failed", e);
            }
            if (!cancelled) {
              setCloudCanSync(true);
              setCloudHydrated(true);
            }
            return; // ⛔ ne pas écraser le store local
          }

          if (cloudStore && typeof cloudStore === "object") {
            const mediaHydratedStore = await hydrateStoreMediaUrls(cloudStore as any).catch(() => cloudStore as any);
            const next: Store = {
              ...initialStore,
              ...(mediaHydratedStore as any),
              profiles: (mediaHydratedStore as any).profiles ?? [],
              friends: (mediaHydratedStore as any).friends ?? [],
              history: (mediaHydratedStore as any).history ?? [],
              dartSets: (mediaHydratedStore as any).dartSets ?? getAllDartSets(),
            };

            if (!cancelled) {
              let mergedFinal: Store | null = null;

              setStore((prev) => {
                const mergedProfiles = mergeProfilesSafe(prev.profiles ?? [], next.profiles ?? []);
                const merged: Store = {
                  ...next,
                  profiles: mergedProfiles,
                  activeProfileId: next.activeProfileId ?? prev.activeProfileId ?? null,
                } as any;

                mergedFinal = merged;
                return mergedFinal as any;
              });

              await Promise.resolve();

              if (mergedFinal) {
                try {
                  await saveStore(mergedFinal);
                } catch {}

                try {
                  if ((mergedFinal as any).dartSets) replaceAllDartSets((mergedFinal as any).dartSets);
                } catch {}

                const hasProfiles = (mergedFinal.profiles ?? []).length > 0;
                const hasActive = !!mergedFinal.activeProfileId;

                const hh = String(window.location.hash || "");
                const isAuthFlow =
                  hh.startsWith("#/auth/callback") ||
                  hh.startsWith("#/auth/reset") ||
                  hh.startsWith("#/auth/forgot") ||
                  hh.startsWith("#/auth/login") ||
                  hh.startsWith("#/auth/signup") ||
                  hh.startsWith("#/account/start") ||
                  isStandalonePublicHash(hh);

                if (!isAuthFlow && hasProfiles && hasActive && !isThemePreviewFrame) {
                  setRouteParams(null);
                  setTab("gameSelect");
                }
              }

              setCloudCanSync(true);
              setCloudHydrated(true);
            }
            return;
          }

          if (!cancelled) {
            setCloudCanSync(true);
            setCloudHydrated(true);
          }
          return;
        }

        if (res?.status === "not_found") {
          if (hasLocalData) {
            const cloudSeed = await exportCloudSnapshot();
            await onlineApi.pushStoreSnapshot(cloudSeed as any, (cloudSeed as any)?.v ?? 8);
            if (!cancelled) {
              setCloudCanSync(true);
              setCloudHydrated(true);
            }
          } else {
            console.warn("[cloud] no snapshot yet + local empty -> skip seed (avoid wiping cloud by mistake)");
            if (!cancelled) {
              setCloudCanSync(true);
              setCloudHydrated(true);
            }
          }
          return;
        }

        console.warn("[cloud] hydrate error (sync disabled)", res?.error || res);
        if (!cancelled) {
          setCloudCanSync(false);
          setCloudHydrated(true);
        }
      } catch (e) {
        console.warn("[cloud] hydrate error (sync disabled)", e);
        if (!cancelled) {
          setCloudCanSync(false);
          setCloudHydrated(true);
        }
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [loading, online?.ready, online?.status, cloudHydrated, hasMeaningfulLocalCloudData]);

  // ============================================================
  // CLOUD AUTO-SYNC LEGACY DISABLED
  // Toute modification reste locale et marque seulement l’état NAS comme dirty.
  // ============================================================
  React.useEffect(() => {
    clearCloudFallbackPushTimer();
    cloudSyncOnRef.current = false;
  }, [loading, cloudHydrated, cloudCanSync, online?.ready, online?.status, clearCloudFallbackPushTimer, tab]);

  React.useEffect(() => {
    clearCloudFallbackPushTimer();
    if (!loading && cloudHydrated && cloudCanSync && online?.ready && online.status === "signed_in") {
      markNasSyncDirty("store_change");
    }
    return clearCloudFallbackPushTimer;
  }, [store, loading, cloudHydrated, cloudCanSync, online?.ready, online?.status, clearCloudFallbackPushTimer, tab]);

  // ============================================================

  // ============================================================
  // CLOUD PUSH FALLBACK REMOVED
  // Ancienne logique debounce supprimée : en mode NAS manuel,
  // aucune écriture réseau ne doit repartir depuis App.tsx.
  // ============================================================

  // ============================================================
  // ✅ DartSets bridge: localStorage dartSetsStore -> App store
  // ============================================================
  React.useEffect(() => {
    const sync = () => {
      try {
        const list = getAllDartSets();
        setStore((prev) => {
          const prevList = Array.isArray((prev as any)?.dartSets) ? (prev as any).dartSets : [];
          if (!list.length && prevList.length && !hasExplicitlyEmptyDartSets()) return prev;
          try {
            if (JSON.stringify(prevList) === JSON.stringify(list)) return prev as any;
          } catch {}
          return ({ ...(prev as any), dartSets: list } as any);
        });
      } catch {}
    };
    sync();
    window.addEventListener("dc-dartsets-updated", sync as any);
    return () => window.removeEventListener("dc-dartsets-updated", sync as any);
  }, []);

  /* Broadcast live store changes, but do not force a full persisted snapshot on every render tick. */
  React.useEffect(() => {
    if (!loading) {
      try {
        window.dispatchEvent(new Event("dc-store-updated"));
      } catch {}
    }
  }, [store, loading]);

  /* Profiles mutator (✅ FIX: merge défensif) */
  function setProfiles(fn: (p: Profile[]) => Profile[]) {
    setStore((s) => {
      const next = {
        ...(s as any),
        profiles: mergeProfilesSafe((s as any)?.profiles ?? [], fn((s as any)?.profiles ?? [])),
      } as any;
      // NAS manuel : toute création/modification de profil local doit être écrite
      // dans IndexedDB avant une sauvegarde NAS, sinon le snapshot peut partir sans elle.
      try { scheduleStorePersist(next as any); } catch {}
      return next;
    });
  }

  const statsWarmStartedProfileRef = React.useRef<string>("");

  // ============================================================
  // ✅ STATS MOBILE ZERO-FREEZE
  // Aucun agrégateur lourd n'est lancé au démarrage. Après une partie, le
  // cache MES FLÉCHETTES est reconstruit seulement quand le navigateur est
  // réellement inactif, avec un délai plus long sur téléphone.
  // ============================================================
  React.useEffect(() => {
    const gameplayActive = isGameplayRouteName(tab);
    // Never start StatsHub/DartSet/X01 aggregation while a gameplay screen owns
    // the main thread. Leaving the play route re-arms this effect automatically.
    if (loading || gameplayActive) return;
    let timer: number | null = null;
    let startupTimer: number | null = null;
    let idleId: any = null;
    let cancelled = false;

    const isConstrained = () => {
      try {
        const nav: any = navigator;
        return Boolean(
          /Android|iPhone|iPad|iPod|Mobile/i.test(nav?.userAgent || "") ||
          (Number(nav?.deviceMemory || 8) > 0 && Number(nav?.deviceMemory || 8) <= 4) ||
          (Number(nav?.hardwareConcurrency || 8) > 0 && Number(nav?.hardwareConcurrency || 8) <= 4)
        );
      } catch {
        return false;
      }
    };

    // P0 NAVIGATION / FLUIDITÉ:
    // Sur téléphone, ces préchauffages sont purement opportunistes mais chacun
    // peut hydrater/décompresser une grosse partie de l'historique. Avec 90+
    // matchs, les lancer automatiquement après le boot ou un save peut empiler
    // plusieurs scans (dartsets, X01 multi, compare, détails) au moment où
    // l'utilisateur navigue. Les pages Stats savent déjà charger leur cache à la
    // demande : on réserve donc ce préchauffage automatique aux appareils non
    // contraints. Aucune donnée/statistique n'est supprimée.
    if (isConstrained()) return;

    const startWarm = (force: boolean) => {
      if (cancelled) return;
      const run = () => {
        if (cancelled) return;
        if (isGameplayRouteName(currentTabRef.current)) return;
        try { if (document.visibilityState === "hidden") return; } catch {}
        const activeId = String((store as any)?.activeProfileId || (store as any)?.profiles?.[0]?.id || "").trim();
        if (!activeId) return;
        const activeProfile = Array.isArray((store as any)?.profiles)
          ? (store as any).profiles.find((p: any) => String(p?.id || "") === activeId) || (store as any).profiles[0] || null
          : null;
        const activeName = String(activeProfile?.name || activeProfile?.displayName || "").trim();
        // PERF NAV: le préchauffage complet est une optimisation, pas une tâche de
        // navigation. Une fois lancé pour un profil, on ne le relance pas à chaque
        // changement d'onglet. Un vrai update d'historique utilise force=true.
        if (!force && statsWarmStartedProfileRef.current === activeId) return;
        if (!force) statsWarmStartedProfileRef.current = activeId;
        void (async () => {
          try {
            const dartSetsMod: any = await import("./components/StatsDartSetsSection");
            await dartSetsMod?.prewarmDartSetStatsRenderCache?.(activeId, activeName, force);
          } catch (err) {
            try { console.warn("[stats] dartsets idle prewarm ignored:", err); } catch {}
          }

          // X01 Multi possède son propre snapshot dérivé de History. On le prépare
          // après Mes fléchettes, jamais en concurrence, afin que l'ouverture de
          // l'onglet ne relise plus tous les payloads match par match.
          if (cancelled || isGameplayRouteName(currentTabRef.current)) return;
          await new Promise<void>((resolve) => window.setTimeout(resolve, isConstrained() ? 220 : 80));
          if (cancelled || isGameplayRouteName(currentTabRef.current)) return;
          try {
            const x01Mod: any = await import("./stats/X01MultiStatsTabFull");
            await x01Mod?.prewarmX01MultiSessions?.(activeId);
          } catch (err) {
            try { console.warn("[stats] x01 multi idle prewarm ignored:", err); } catch {}
          }

          if (cancelled || isGameplayRouteName(currentTabRef.current)) return;
          await new Promise<void>((resolve) => window.setTimeout(resolve, isConstrained() ? 180 : 70));
          try {
            const compareMod: any = await import("./pages/StatsX01Compare");
            await compareMod?.prewarmX01CompareSamples?.(activeId, activeName || "Joueur", force);
          } catch (err) {
            try { console.warn("[stats] x01 compare prewarm ignored:", err); } catch {}
          }

          if (cancelled || isGameplayRouteName(currentTabRef.current)) return;
          await new Promise<void>((resolve) => window.setTimeout(resolve, isConstrained() ? 220 : 80));
          try {
            const bridgeMod: any = await import("./lib/statsBridge");
            await bridgeMod?.prewarmProfileDetailStats?.(activeId);
          } catch (err) {
            try { console.warn("[stats] cricket/x01 detail prewarm ignored:", err); } catch {}
          }
        })();
      };
      const ric: any = (window as any).requestIdleCallback;
      if (typeof ric === "function") {
        // On constrained phones, never force a stats warm-up by timeout: an idle
        // task is useful only if the browser is actually idle. Forcing it while
        // the user is navigating is exactly the kind of background work that
        // creates visible jank. Desktop keeps a generous timeout.
        idleId = isConstrained() ? ric(run) : ric(run, { timeout: 2500 });
      } else {
        timer = window.setTimeout(run, isConstrained() ? 4200 : 1400);
      }
    };

    const scheduleWarm = (force: boolean, delay: number) => {
      if (timer != null) window.clearTimeout(timer);
      try { if (idleId != null) (window as any).cancelIdleCallback?.(idleId); } catch {}
      idleId = null;
      timer = window.setTimeout(() => startWarm(force), delay);
    };

    // Migration unique des anciens historiques : uniquement lors d'un vrai idle,
    // sans timeout requestIdleCallback. prewarm() quitte immédiatement si le cache existe.
    startupTimer = window.setTimeout(
      () => startWarm(false),
      isConstrained() ? 3600 : 1100
    );

    const onHistoryUpdated = () => scheduleWarm(true, isConstrained() ? 4200 : 1600);
    window.addEventListener("dc-history-updated", onHistoryUpdated);
    return () => {
      cancelled = true;
      if (timer != null) window.clearTimeout(timer);
      if (startupTimer != null) window.clearTimeout(startupTimer);
      try { if (idleId != null) (window as any).cancelIdleCallback?.(idleId); } catch {}
      window.removeEventListener("dc-history-updated", onHistoryUpdated);
    };
  }, [loading, (store as any)?.activeProfileId, (store as any)?.profiles?.length]);

  React.useEffect(() => {
    const gameplayActive = isGameplayRouteName(tab);
    if (loading || showSplash || gameplayActive) return;
    let timer: number | null = null;
    let idleId: any = null;
    const preloadPage = (loader: () => Promise<unknown>) => {
      loader().catch((err) => {
        try { console.warn("[preload] lazy chunk ignored:", err); } catch {}
      });
    };
    const constrained = (() => {
      try {
        const nav: any = navigator;
        return /Android|iPhone|iPad|iPod|Mobile/i.test(nav?.userAgent || "") || Number(nav?.deviceMemory || 8) <= 4;
      } catch { return false; }
    })();
    // Mobile : ne pas télécharger ni parser les pages non visitées.
    // Ce test réutilise la variable locale existante, sans appel à une
    // fonction absente du module App.tsx.
    if (constrained) return;
    const preloadLight = () => {
      if (isGameplayRouteName(currentTabRef.current)) return;
      // Pages de navigation principales : chargées seulement quand le navigateur
      // est réellement libre, afin que le premier clic suivant soit instantané.
      preloadPage(() => import("./pages/Home"));
      preloadPage(() => import("./pages/Games"));
      preloadPage(() => import("./pages/Profiles"));
      preloadPage(() => import("./pages/ProfilesBots"));
      preloadPage(() => import("./pages/Settings"));
      preloadPage(() => import("./pages/StatsShell"));
      preloadPage(() => import("./pages/TournamentsHome"));
      // StatsHub est volontairement exclu du preload mobile : son gros chunk ne
      // doit jamais être parsé pendant que l'utilisateur navigue ailleurs.
      if (!constrained) preloadPage(() => import("./pages/StatsHub"));
    };
    const ric: any = (window as any).requestIdleCallback;
    if (typeof ric === "function") idleId = ric(preloadLight);
    else timer = window.setTimeout(preloadLight, constrained ? 6000 : 900);
    return () => {
      if (timer != null) window.clearTimeout(timer);
      try { if (idleId != null) (window as any).cancelIdleCallback?.(idleId); } catch {}
    };
  }, [loading, showSplash, tab]);

  // ============================================================
  // MONETIZATION / HISTORY FINALIZATION
  // Une partie ne compte pour la publicité qu'après un History.upsert réussi.
  // Cela garantit que l'interstitiel ne récompense jamais une sauvegarde échouée
  // et évite les doubles écritures IndexedDB observées sur certains sports.
  // ============================================================
  async function persistFinishedMatchForAds(saved: any, mode: string): Promise<boolean> {
    try {
      applyOrganizationPlayContext(saved);
      await History.upsert(saved);
      try { markCompletedMatchForAds(String(saved?.id || ""), String(mode || saved?.kind || "game")); } catch {}
      return true;
    } catch (error) {
      try { console.warn("[history] final match persistence failed", { id: saved?.id, mode, error }); } catch {}
      return false;
    }
  }

  /* --------------------------------------------
      pushHistory (FIN DE PARTIE)
  -------------------------------------------- */
  function pushHistory(m: MatchRecord, options?: { navigate?: boolean; confirmPersistence?: boolean; suppressFailureAlert?: boolean }): Promise<boolean> {
    const now = Date.now();
    const id = (m as any)?.id || (m as any)?.matchId || `x01-${now}-${Math.random().toString(36).slice(2, 8)}`;

    const rawPlayers = (m as any)?.players ?? (m as any)?.payload?.players ?? [];
    const teamAProfileIds = Array.isArray((m as any)?.teamAProfileIds)
      ? (m as any).teamAProfileIds.map((v: any) => String(v))
      : Array.isArray((m as any)?.summary?.teamAProfileIds)
      ? (m as any).summary.teamAProfileIds.map((v: any) => String(v))
      : [];
    const teamBProfileIds = Array.isArray((m as any)?.teamBProfileIds)
      ? (m as any).teamBProfileIds.map((v: any) => String(v))
      : Array.isArray((m as any)?.summary?.teamBProfileIds)
      ? (m as any).summary.teamBProfileIds.map((v: any) => String(v))
      : [];
    const players = rawPlayers.map((p: any) => {
      const pid = String(p?.id ?? "");
      const prof = safeArray(store?.profiles).find((pr) => String(pr.id) === pid);
      const teamIndex = p?.teamIndex !== undefined
        ? Number(p.teamIndex)
        : teamAProfileIds.includes(pid)
        ? 0
        : teamBProfileIds.includes(pid)
        ? 1
        : undefined;
      return {
        id: pid,
        name: p?.name ?? prof?.name ?? prof?.displayName ?? "",
        avatarUrl: p?.avatarUrl ?? prof?.avatarUrl ?? null,
        avatarDataUrl: p?.avatarDataUrl ?? prof?.avatarDataUrl ?? null,
        teamIndex,
        team: p?.team ?? (teamIndex === 0 ? "A" : teamIndex === 1 ? "B" : undefined),
      };
    });

    const summary = (m as any)?.summary ?? (m as any)?.payload?.summary ?? null;
    const winnerTeamRaw = (m as any)?.winnerTeam ?? summary?.winnerTeam ?? (m as any)?.winner ?? summary?.winner ?? null;
    const winnerTeamIndex = winnerTeamRaw === "A" || winnerTeamRaw === 0 || winnerTeamRaw === "0"
      ? 0
      : winnerTeamRaw === "B" || winnerTeamRaw === 1 || winnerTeamRaw === "1"
      ? 1
      : null;
    const originalPayload =
      (m as any)?.payload && typeof (m as any)?.payload === "object"
        ? ({ ...((m as any).payload as any) } as any)
        : {};
    const richPlayers = Array.isArray(originalPayload?.players) && originalPayload.players.length
      ? originalPayload.players
      : rawPlayers;

    const saved: any = {
      id,
      kind: (m as any)?.kind || "x01",
      ...((m as any)?.kind==="axe_throwing_local"?{sport:"axethrowing",mode:"axe_throwing_local",game:{sport:"axethrowing",mode:"axe_throwing_local"},matchId:id}:{}),
      ...((m as any)?.kind==="bowling_tenpin"?{sport:"bowling",mode:"bowling_tenpin",game:{sport:"bowling",mode:"bowling_tenpin"},matchId:id}:{}),
      status: "finished",
      players: String((m as any)?.kind || "").toLowerCase() === "scram" && Array.isArray(richPlayers) && richPlayers.length ? richPlayers : players,
      winnerId: (m as any)?.winnerId || (m as any)?.payload?.winnerId || null,
      winnerIds: Array.isArray((m as any)?.winnerIds)
        ? (m as any).winnerIds
        : Array.isArray((m as any)?.summary?.winnerIds)
        ? (m as any).summary.winnerIds
        : Array.isArray((m as any)?.payload?.winnerIds)
        ? (m as any).payload.winnerIds
        : [],
      createdAt: (m as any)?.createdAt || now,
      updatedAt: now,
      summary,
      payload: {
        ...originalPayload,
        players: richPlayers,
        summary: originalPayload?.summary ?? summary ?? null,
        kind: originalPayload?.kind ?? (m as any)?.kind ?? "x01",
        mode: originalPayload?.mode ?? (m as any)?.kind ?? "x01",
      },
    };

    // TOSSIT (V113) and the four 5 VIES/CHASE/HALVE-IT/SPLIT SCORE flows
    // must wait for the authoritative History V4 commit before updating the
    // in-memory mirror. Other modes retain their legacy optimistic behavior.
    const isTossitMatch = String(saved.kind).toLowerCase() === "tossit" || String(saved.payload?.sport).toLowerCase() === "tossit";
    const confirmBeforeMirror = isTossitMatch || options?.confirmPersistence === true;
    const updateVisibleHistory = () => {
      try { recordProfileUsageFromMatch(saved, saved.kind, safeArray(store?.profiles)); } catch {}
      setStore((s) => {
        const list = [...((s as any).history ?? [])];
        const i = list.findIndex((r: any) => r.id === saved.id);
        if (i >= 0) list[i] = saved;
        else list.unshift(saved);
        const next = { ...(s as any), history: list } as any;
        scheduleStorePersist(next);
        return next;
      });
    };
    if (!confirmBeforeMirror) updateVisibleHistory();

    // IndexedDB remains the single History V4 source of truth.
    // Do not publish uncommitted matches for either TOSSIT or the four modes.
    // V219 : sécuriser le résultat final AVANT l'écriture asynchrone.
    // Ce secours, propre au compte connecté, survit à une fermeture brutale.
    const dartsFinalMode: DartsFinalMode | null = options?.confirmPersistence === true
      ? String(saved.kind).toLowerCase() === "five_lives"
        ? ((m as any)?.variantId === "chase" || (m as any)?.payload?.variantId === "chase" ? "chase" : "five_lives")
        : (["halve_it", "split_score"].includes(String(saved.kind).toLowerCase())
          ? String(saved.kind).toLowerCase() as DartsFinalMode : null)
      : null;
    const pendingScope = getStorageUser();
    if (dartsFinalMode && !stagePendingDartsFinalResult(dartsFinalMode, saved, pendingScope)) {
      console.warn("[darts final] stockage de secours indisponible : seule la sauvegarde History V4 est tentée", saved.id);
    }
    const upsertPromise = persistFinishedMatchForAds(saved, String(saved.kind || "game"));
    if (dartsFinalMode) {
      void upsertPromise.then((committed) => {
        if (committed) clearPendingDartsFinalResult(String(saved.id), pendingScope);
      });
    }
    if (confirmBeforeMirror) {
      void upsertPromise.then((committed) => { if (committed) updateVisibleHistory(); });
    }

    // LOCAL-FIRST WAVE 4: every online mirror/upload is chained AFTER the
    // canonical IndexedDB commit. A failed local save therefore cannot produce a
    // remote-only match or online stats row.
    void upsertPromise.then((localSaved) => {
      if (!localSaved) return;
    try {
      const payloadAny: any = saved.payload ?? {};
      const lobbyCode = String(payloadAny?.lobbyCode || payloadAny?.onlineLobbyCode || "").trim().toUpperCase();
      const isOnlineMatch = payloadAny?.online === true || payloadAny?.source === "online" || !!lobbyCode || String(payloadAny?.onlineMode || "").toLowerCase().includes("online");
      // Ne pollue plus dc_online_matches_v1 avec les parties locales/training :
      // cette clé doit rester strictement ONLINE pour StatsOnline et les classements Online.
      if (isOnlineMatch) {
        const raw = localStorage.getItem(LS_ONLINE_MATCHES_KEY);
        const list = raw ? safeJsonParse<any[]>(raw, []) : [];
        const onlineSummary: any = saved.summary ?? payloadAny?.summary ?? null;
        const onlinePerPlayer: any[] = Array.isArray(onlineSummary?.perPlayer) ? onlineSummary.perPlayer : [];
        const onlineSummaryPlayers = onlineSummary?.players && typeof onlineSummary.players === "object" ? onlineSummary.players : {};
        const onlineDetailedByPlayer = onlineSummary?.detailedByPlayer && typeof onlineSummary.detailedByPlayer === "object" ? onlineSummary.detailedByPlayer : {};

        // V5 CLEANUP/STATS FIX : certains matchs Online X01 ont un summary.players
        // ou un summary.legacy complet, mais pas de perPlayer exploitable. Le miroir
        // dc_online_matches_v1 ne doit plus enregistrer darts/score à 0 dans ce cas.
        const legacyMaps: any = onlineSummary?.legacy && typeof onlineSummary.legacy === "object" ? onlineSummary.legacy : {};
        const legacyIds = Array.from(new Set([
          ...Object.keys(legacyMaps?.darts || {}),
          ...Object.keys(legacyMaps?.points || {}),
          ...Object.keys(legacyMaps?.avg3 || {}),
          ...Object.keys(legacyMaps?.bestVisit || {}),
          ...Object.keys(legacyMaps?.bestCheckout || {}),
          ...Object.keys(legacyMaps?.singles || {}),
          ...Object.keys(legacyMaps?.doubles || {}),
          ...Object.keys(legacyMaps?.triples || {}),
          ...Object.keys(legacyMaps?.bulls || {}),
          ...Object.keys(legacyMaps?.dbulls || {}),
          ...Object.keys(legacyMaps?.misses || {}),
          ...Object.keys(legacyMaps?.busts || {}),
        ]));
        const onlineLegacyRows = legacyIds.map((pid: any) => ({
          id: pid,
          playerId: pid,
          name: (saved.players || []).find((p: any) => String(p?.id) === String(pid))?.name || String(pid),
          darts: Number(legacyMaps?.darts?.[pid] || 0),
          _sumPoints: Number(legacyMaps?.points?.[pid] || 0),
          avg3: Number(legacyMaps?.avg3?.[pid] || 0),
          bestVisit: Number(legacyMaps?.bestVisit?.[pid] || 0),
          bestCheckout: Number(legacyMaps?.bestCheckout?.[pid] || 0),
          singles: Number(legacyMaps?.singles?.[pid] || 0),
          doubles: Number(legacyMaps?.doubles?.[pid] || 0),
          triples: Number(legacyMaps?.triples?.[pid] || 0),
          bull: Number(legacyMaps?.bulls?.[pid] || 0),
          dBull: Number(legacyMaps?.dbulls?.[pid] || 0),
          miss: Number(legacyMaps?.misses?.[pid] || 0),
          bust: Number(legacyMaps?.busts?.[pid] || 0),
          buckets: {
            "60+": Number(legacyMaps?.h60?.[pid] || 0),
            "100+": Number(legacyMaps?.h100?.[pid] || 0),
            "140+": Number(legacyMaps?.h140?.[pid] || 0),
            "180": Number(legacyMaps?.h180?.[pid] || 0),
          },
        }));
        const onlineStatsSource = onlinePerPlayer.length
          ? onlinePerPlayer
          : Object.values(onlineSummaryPlayers || {}).length
          ? Object.values(onlineSummaryPlayers || {})
          : Object.values(onlineDetailedByPlayer || {}).length
          ? Object.values(onlineDetailedByPlayer || {})
          : onlineLegacyRows;
        const onlineStats = onlineStatsSource.reduce((acc: any, st: any) => {
          const buckets = st?.buckets || {};
          const hitsS = Number(st?.singles ?? st?.hitsS ?? st?.hits?.S ?? st?.hits?.s ?? st?.hitsSingle ?? 0);
          const hitsD = Number(st?.doubles ?? st?.hitsD ?? st?.hits?.D ?? st?.hits?.d ?? st?.hitsDouble ?? 0);
          const hitsT = Number(st?.triples ?? st?.hitsT ?? st?.hits?.T ?? st?.hits?.t ?? st?.hitsTriple ?? 0);
          const bull = Number(st?.bull ?? st?.bulls ?? st?.hits?.Bull ?? st?.hits?.bull ?? 0);
          const dbull = Number(st?.dBull ?? st?.dbull ?? st?.dbulls ?? st?.hits?.DBull ?? st?.hits?.dbull ?? 0);
          acc.darts += Number(st?.darts ?? st?.dt ?? st?.dartsThrown ?? 0);
          acc.totalScore += Number(st?._sumPoints ?? st?.points ?? st?.totalScore ?? st?.totalscore ?? 0);
          acc.bestVisit = Math.max(acc.bestVisit, Number(st?.bestVisit ?? st?.bv ?? 0));
          acc.bestCheckout = Math.max(acc.bestCheckout, Number(st?.bestCheckout ?? st?.bc ?? 0));
          acc.breakdown.s += hitsS;
          acc.breakdown.d += hitsD;
          acc.breakdown.t += hitsT;
          acc.breakdown.bull += bull;
          acc.breakdown.dbull += dbull;
          acc.breakdown.miss += Number(st?.miss ?? st?.misses ?? st?.hits?.M ?? st?.hits?.m ?? 0);
          acc.breakdown.bust += Number(st?.bust ?? st?.busts ?? 0);
          acc.breakdown.hits += hitsS + hitsD + hitsT + bull + dbull;
          acc.buckets["60+"] += Number(buckets["60+"] ?? st?.h60 ?? 0);
          acc.buckets["100+"] += Number(buckets["100+"] ?? st?.h100 ?? 0);
          acc.buckets["140+"] += Number(buckets["140+"] ?? st?.h140 ?? 0);
          acc.buckets["180"] += Number(buckets["180"] ?? st?.h180 ?? 0);
          return acc;
        }, { darts: 0, totalScore: 0, bestVisit: 0, bestCheckout: 0, breakdown: { hits: 0, miss: 0, s: 0, d: 0, t: 0, bull: 0, dbull: 0, bust: 0 }, buckets: { "60+": 0, "100+": 0, "140+": 0, "180": 0 } });
        list.unshift({
          id: saved.id,
          mode: payloadAny?.onlineMode || saved.kind,
          online: true,
          source: "online",
          lobbyCode: lobbyCode || null,
          createdAt: saved.createdAt,
          finishedAt: saved.updatedAt,
          players: saved.players,
          winnerId: saved.winnerId,
          summary: onlineSummary,
          payload: saved.payload ?? null,
          stats: payloadAny?.stats ?? onlineStats,
        });
        localStorage.setItem(LS_ONLINE_MATCHES_KEY, safeJsonStringify(list.slice(0, 200), "[]"));
      }
    } catch {}

    try {
      const supported = ["x01", "cricket", "killer", "shanghai", "golf", "warfare", "battle_royale", "five_lives", "gros_6", "scram", "batard", "capital", "territories", "clock"];
      const lobbyCode = String((saved.payload as any)?.lobbyCode || "").trim().toUpperCase();
      if (supported.includes(saved.kind) && lobbyCode) {
        onlineApi
          .uploadMatch({
            mode: ((saved.payload as any)?.onlineMode || saved.kind) as any,
            payload: {
              lobbyCode,
              online: true,
              onlineV10: true,
              summary: saved.summary ?? null,
              payload: saved.payload ?? null,
            },
            isTraining: false,
            startedAt: saved.createdAt,
            finishedAt: saved.updatedAt,
          })
          .catch(() => {});
      }
    } catch {}
    });

    const shouldNavigate = options?.navigate !== false;
    const nav = () => {
      if (shouldNavigate) go("statsHub", { tab: "history" });
    };

    const onLocalPersistFailed = () => {
      try {
        window.dispatchEvent(new CustomEvent("msc:local-match-save-failed", {
          detail: { id: String(saved?.id || ""), kind: String(saved?.kind || "game"), at: Date.now() },
        }));
      } catch {}
      // TOSSIT and the four modes have their own non-blocking retry UI.
      // Preserve alerts for all other gameplay modes.
      if (!isTossitMatch && options?.suppressFailureAlert !== true) {
        try {
          window.alert("La partie n'a pas pu être enregistrée localement. Elle reste affichée afin que tu puisses réessayer sans perdre le résultat.");
        } catch {}
      }
    };

    if (shouldNavigate) {
      void upsertPromise.then((localSaved) => {
        if (localSaved) nav();
        else onLocalPersistFailed();
      });
    } else {
      void upsertPromise.then((localSaved) => {
        if (!localSaved) onLocalPersistFailed();
      });
    }

    // The gameplay screen can now await the authoritative History V4 commit.
    // Existing callers may continue to ignore the returned promise.
    return upsertPromise;
  }

  // V219 : reprise automatique des résultats finalisés restés en attente après
  // une fermeture pendant History.upsert. Idempotent : même id, jamais un nouvel id.
  const dartsFinalRecoveryScopeRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (loading) return;
    const scope = getStorageUser() || "local";
    if (dartsFinalRecoveryScopeRef.current === scope) return;
    dartsFinalRecoveryScopeRef.current = scope;
    const pending = listPendingDartsFinalResults(scope);
    if (!pending.length) return;
    void (async () => {
      for (const item of pending) {
        const committed = await recoverPendingDartsFinalResult(item.id, scope, async (record) => {
          const existing = await History.get(item.id).catch(() => null);
          if (existing?.status === "finished") return true;
          return persistFinishedMatchForAds(record, String(record.kind || item.mode));
        });
        if (committed) {
          // L'historique canonique émet dc-history-updated ; informer aussi les
          // cartes de configuration et la navigation déjà ouvertes.
          try { window.dispatchEvent(new Event("dc-history-updated")); } catch {}
        }
      }
    })();
  }, [loading, (store as any)?.activeProfileId]);

  // ONLINE V10 — publie le route/config actuel quand une page de gameplay online est ouverte.
  // Cela donne au NAS une source de vérité minimale pour spectateur/reprise/invité,
  // sans écrire de snapshot lourd à chaque dart.
  React.useEffect(() => {
    const ctx = readOnlineRouteContext(routeParams);
    const routeName = String(tab || "");
    if (!ctx?.lobbyCode || !ONLINE_GAMEPLAY_TABS.has(routeName)) return;

    const state = {
      online: true,
      onlineV10: true,
      phase: "playing",
      route: routeName,
      mode: ctx.onlineMode || ctx.mode || routeName,
      onlineMode: ctx.onlineMode || ctx.mode || routeName,
      lobbyCode: ctx.lobbyCode,
      lobbyId: ctx.lobbyId || null,
      config: routeParams?.config || null,
      updatedAt: Date.now(),
    };

    onlineApi
      .updateMatchState({ lobbyCode: ctx.lobbyCode, status: "started" as any, state })
      .catch((e: any) => console.warn("[ONLINE V10] updateMatchState route snapshot failed", e?.message || e));
  }, [tab, routeParams?.lobbyCode, routeParams?.onlineMode, routeParams?.mode, routeParams?.config]);


  /* --------------------------------------------
      pushPetanqueHistory (FIN DE PARTIE PÉTANQUE)
      - écrit dans store.history + History (IDB)
      - redirige vers stats Pétanque
  -------------------------------------------- */
  function pushPetanqueHistory(m: any) {
    const now = Date.now();
    const id = (m as any)?.id || (m as any)?.matchId || `petanque-${now}-${Math.random().toString(36).slice(2, 8)}`;

    const rawPlayers = (m as any)?.players ?? (m as any)?.payload?.players ?? [];
    const teamAProfileIds = Array.isArray((m as any)?.teamAProfileIds)
      ? (m as any).teamAProfileIds.map((v: any) => String(v))
      : Array.isArray((m as any)?.summary?.teamAProfileIds)
      ? (m as any).summary.teamAProfileIds.map((v: any) => String(v))
      : [];
    const teamBProfileIds = Array.isArray((m as any)?.teamBProfileIds)
      ? (m as any).teamBProfileIds.map((v: any) => String(v))
      : Array.isArray((m as any)?.summary?.teamBProfileIds)
      ? (m as any).summary.teamBProfileIds.map((v: any) => String(v))
      : [];
    const players = rawPlayers.map((p: any) => {
      const pid = String(p?.id ?? "");
      const prof = safeArray(store?.profiles).find((pr) => String(pr.id) === pid);
      const teamIndex = p?.teamIndex !== undefined
        ? Number(p.teamIndex)
        : teamAProfileIds.includes(pid)
        ? 0
        : teamBProfileIds.includes(pid)
        ? 1
        : undefined;
      return {
        id: pid,
        name: p?.name ?? prof?.name ?? prof?.displayName ?? "",
        avatarUrl: p?.avatarUrl ?? prof?.avatarUrl ?? null,
        avatarDataUrl: p?.avatarDataUrl ?? prof?.avatarDataUrl ?? null,
        teamIndex,
        team: p?.team ?? (teamIndex === 0 ? "A" : teamIndex === 1 ? "B" : undefined),
      };
    });

    const summary = (m as any)?.summary ?? (m as any)?.payload?.summary ?? null;

    const saved: any = {
      id,
      kind: (m as any)?.kind || "petanque",
      sport: "petanque",
      status: "finished",
      players,
      winnerId: (m as any)?.winnerId || (m as any)?.payload?.winnerId || null,
      createdAt: (m as any)?.createdAt || now,
      updatedAt: now,
      summary,
      payload: { ...(m as any), players, summary, kind: (m as any)?.kind || "petanque", sport: "petanque" },
    };

    setStore((s) => {
      const list = [...((s as any).history ?? [])];
      const i = list.findIndex((r: any) => r.id === saved.id);
      if (i >= 0) list[i] = saved;
      else list.unshift(saved);
      const next = { ...(s as any), history: list } as any;
      scheduleStorePersist(next);
      return next;
    });

    const persistPromise = persistFinishedMatchForAds(saved, "petanque");

    // ✅ Pétanque: pas d'upload match (pour l'instant) — uniquement stats locales.
    // On n'ouvre le résultat qu'après la tentative de persistance.
    void persistPromise.finally(() => go("petanque_stats_history", { focusMatchId: id }));
  }

  /* --------------------------------------------
      pushBabyFootHistory (FIN DE MATCH BABY-FOOT)
      - écrit dans store.history + History (IDB)
      - redirige vers historique Baby-Foot
  -------------------------------------------- */
  function pushBabyFootHistory(m: any) {
    const now = Date.now();
    const id = (m as any)?.id || (m as any)?.matchId || `babyfoot-${now}-${Math.random().toString(36).slice(2, 8)}`;

    const rawPlayers = (m as any)?.players ?? (m as any)?.payload?.players ?? [];
    const teamAProfileIds = Array.isArray((m as any)?.teamAProfileIds)
      ? (m as any).teamAProfileIds.map((v: any) => String(v))
      : Array.isArray((m as any)?.summary?.teamAProfileIds)
      ? (m as any).summary.teamAProfileIds.map((v: any) => String(v))
      : [];
    const teamBProfileIds = Array.isArray((m as any)?.teamBProfileIds)
      ? (m as any).teamBProfileIds.map((v: any) => String(v))
      : Array.isArray((m as any)?.summary?.teamBProfileIds)
      ? (m as any).summary.teamBProfileIds.map((v: any) => String(v))
      : [];
    const players = rawPlayers.map((p: any) => {
      const pid = String(p?.id ?? "");
      const prof = safeArray(store?.profiles).find((pr) => String(pr.id) === pid);
      const teamIndex = p?.teamIndex !== undefined
        ? Number(p.teamIndex)
        : teamAProfileIds.includes(pid)
        ? 0
        : teamBProfileIds.includes(pid)
        ? 1
        : undefined;
      return {
        id: pid,
        name: p?.name ?? prof?.name ?? prof?.displayName ?? "",
        avatarUrl: p?.avatarUrl ?? prof?.avatarUrl ?? null,
        avatarDataUrl: p?.avatarDataUrl ?? prof?.avatarDataUrl ?? null,
        teamIndex,
        team: p?.team ?? (teamIndex === 0 ? "A" : teamIndex === 1 ? "B" : undefined),
      };
    });

    const summary = (m as any)?.summary ?? (m as any)?.payload?.summary ?? null;
    const winnerTeamRaw = m?.winnerTeam ?? summary?.winnerTeam ?? m?.payload?.winnerTeam ?? m?.winner ?? summary?.winner ?? null;
    const winnerTeamIndex = winnerTeamRaw === "A" || winnerTeamRaw === 0 || winnerTeamRaw === "0"
      ? 0 : winnerTeamRaw === "B" || winnerTeamRaw === 1 || winnerTeamRaw === "1" ? 1 : null;


// ✅ Unified lightweight stats for StatsHub aggregation
const unifiedStats = (() => {
  try {
    const s: any = summary || {};
    const scoreA = Number(s?.scoreA ?? s?.teamA?.score ?? 0) || 0;
    const scoreB = Number(s?.scoreB ?? s?.teamB?.score ?? 0) || 0;
    const setsA = Number(s?.setsA ?? s?.teamA?.sets ?? 0) || 0;
    const setsB = Number(s?.setsB ?? s?.teamB?.sets ?? 0) || 0;
    const winnerTeam = winnerTeamIndex ?? (scoreA === scoreB ? null : scoreA > scoreB ? 0 : 1);
    const duration = Number(s?.durationMs ?? s?.duration ?? 0) || 0;

    return {
      sport: "babyfoot",
      mode: "babyfoot",
      players: Array.isArray(players)
        ? players.map((p: any) => ({
            id: String(p?.id ?? ""),
            name: String(p?.name ?? ""),
            win: winnerTeam != null ? (Number(p?.teamIndex ?? -1) === Number(winnerTeam)) : undefined,
            score: Number(p?.teamIndex ?? -1) === 0 ? scoreA : scoreB,
          }))
        : [],
      global: { scoreA, scoreB, setsA, setsB, winnerTeam, duration },
    };
  } catch {
    return { sport: "babyfoot", mode: "babyfoot", players: [], global: {} };
  }
})();


    const saved: any = {
      id,
      kind: (m as any)?.kind || "babyfoot",
      sport: "babyfoot",
      status: "finished",
      players,
      winnerId: (m as any)?.winnerId || (m as any)?.payload?.winnerId || null,
      createdAt: (m as any)?.createdAt || now,
      updatedAt: now,
      summary,
      teamAProfileIds,
      teamBProfileIds,
      payload: {
        ...(m as any),
        players,
        summary,
        teamAProfileIds,
        teamBProfileIds,
        kind: (m as any)?.kind || "babyfoot",
        sport: "babyfoot",
        status: "finished",
        stats: summary?.stats ?? (m as any)?.stats ?? unifiedStats,
        statsIndex: unifiedStats,
      },
    };


    setStore((s) => {
      const list = [...((s as any).history ?? [])];
      const i = list.findIndex((r: any) => r.id === saved.id);
      if (i >= 0) list[i] = saved;
      else list.unshift(saved);
      const next = { ...(s as any), history: list } as any;
      scheduleStorePersist(next);
      return next;
    });

    const persistPromise = persistFinishedMatchForAds(saved, "baby_foot");

    try {
      const payloadAny: any = saved.payload ?? {};
      const lobbyCode = String(payloadAny?.lobbyCode || payloadAny?.onlineLobbyCode || "").trim().toUpperCase();
      const isOnlineMatch = payloadAny?.online === true || payloadAny?.source === "online" || !!lobbyCode || String(payloadAny?.onlineMode || "").toLowerCase() === "babyfoot";
      if (isOnlineMatch) {
        const raw = localStorage.getItem(LS_ONLINE_MATCHES_KEY);
        const list = raw ? safeJsonParse<any[]>(raw, []) : [];
        list.unshift({
          id: saved.id,
          mode: "babyfoot",
          online: true,
          source: "online",
          lobbyCode: lobbyCode || null,
          createdAt: saved.createdAt,
          finishedAt: saved.updatedAt,
          players: saved.players,
          winnerId: saved.winnerId,
          summary: saved.summary,
          payload: saved.payload ?? null,
          stats: payloadAny?.stats ?? unifiedStats,
        });
        localStorage.setItem(LS_ONLINE_MATCHES_KEY, safeJsonStringify(list.slice(0, 200), "[]"));

        if (lobbyCode) {
          onlineApi
            .uploadMatch({
              mode: "babyfoot" as any,
              payload: {
                lobbyCode,
                online: true,
                onlineV10: true,
                summary: saved.summary ?? null,
                payload: saved.payload ?? null,
              },
              isTraining: false,
              startedAt: saved.createdAt,
              finishedAt: saved.updatedAt,
            } as any)
            .catch((error: any) => console.warn("[BabyFoot Online] uploadMatch failed", error?.message || error));
        }
      }
    } catch {}

    if ((m as any)?.stayOnBabyFootPlayAfterFinish) {
      void persistPromise;
      return;
    }
    void persistPromise.finally(() => go("babyfoot_stats_history", { focusMatchId: id }));
  }

  /* --------------------------------------------
      pushPingPongHistory (FIN DE MATCH PING-PONG)
      - écrit dans store.history + History (IDB)
      - redirige vers historique Ping-Pong
  -------------------------------------------- */
  function pushPingPongHistory(m: any) {
    const now = Date.now();
    const id = (m as any)?.id || (m as any)?.matchId || `pingpong-${now}-${Math.random().toString(36).slice(2, 8)}`;

    const rawPlayers = (m as any)?.players ?? (m as any)?.payload?.players ?? [];
    const teamAProfileIds = Array.isArray((m as any)?.teamAProfileIds)
      ? (m as any).teamAProfileIds.map((v: any) => String(v))
      : Array.isArray((m as any)?.summary?.teamAProfileIds)
      ? (m as any).summary.teamAProfileIds.map((v: any) => String(v))
      : [];
    const teamBProfileIds = Array.isArray((m as any)?.teamBProfileIds)
      ? (m as any).teamBProfileIds.map((v: any) => String(v))
      : Array.isArray((m as any)?.summary?.teamBProfileIds)
      ? (m as any).summary.teamBProfileIds.map((v: any) => String(v))
      : [];
    const players = rawPlayers.map((p: any) => {
      const pid = String(p?.id ?? "");
      const prof = safeArray(store?.profiles).find((pr) => String(pr.id) === pid);
      const teamIndex = p?.teamIndex !== undefined
        ? Number(p.teamIndex)
        : teamAProfileIds.includes(pid)
        ? 0
        : teamBProfileIds.includes(pid)
        ? 1
        : undefined;
      return {
        id: pid,
        name: p?.name ?? prof?.name ?? prof?.displayName ?? "",
        avatarUrl: p?.avatarUrl ?? prof?.avatarUrl ?? null,
        avatarDataUrl: p?.avatarDataUrl ?? prof?.avatarDataUrl ?? null,
        teamIndex,
        team: p?.team ?? (teamIndex === 0 ? "A" : teamIndex === 1 ? "B" : undefined),
      };
    });

    const summary = (m as any)?.summary ?? (m as any)?.payload?.summary ?? null;


// ✅ Unified lightweight stats for StatsHub aggregation
const unifiedStats = (() => {
  try {
    const s: any = summary || {};
    const setsA = Number(s?.setsA ?? s?.sideA?.sets ?? 0) || 0;
    const setsB = Number(s?.setsB ?? s?.sideB?.sets ?? 0) || 0;
    const pointsA = Number(s?.pointsA ?? s?.sideA?.points ?? 0) || 0;
    const pointsB = Number(s?.pointsB ?? s?.sideB?.points ?? 0) || 0;
    const winnerSide = s?.winnerSideId ?? (setsA === setsB ? null : setsA > setsB ? "A" : "B");
    const duration = Number(s?.durationMs ?? s?.duration ?? 0) || 0;

    return {
      sport: "pingpong",
      mode: "pingpong",
      players: [
        { id: "side-A", name: "Side A", win: winnerSide === "A", score: setsA, special: { points: pointsA } },
        { id: "side-B", name: "Side B", win: winnerSide === "B", score: setsB, special: { points: pointsB } },
      ],
      global: { setsA, setsB, pointsA, pointsB, winnerSide, duration },
    };
  } catch {
    return { sport: "pingpong", mode: "pingpong", players: [], global: {} };
  }
})();


    const saved: any = {
      id,
      kind: (m as any)?.kind || "pingpong",
      sport: "pingpong",
      status: "finished",
      players,
      winnerId: (m as any)?.winnerId || (m as any)?.payload?.winnerId || null,
      createdAt: (m as any)?.createdAt || now,
      updatedAt: now,
      summary,
      payload: { ...(m as any), players, summary, kind: (m as any)?.kind || "pingpong", sport: "pingpong", stats: unifiedStats },
    };


    setStore((s) => {
      const list = [...((s as any).history ?? [])];
      const i = list.findIndex((r: any) => r.id === saved.id);
      if (i >= 0) list[i] = saved;
      else list.unshift(saved);
      const next = { ...(s as any), history: list } as any;
      scheduleStorePersist(next);
      return next;
    });

    const persistPromise = persistFinishedMatchForAds(saved, "ping_pong");
    void persistPromise.finally(() => go("pingpong_stats_history", { focusMatchId: id }));
  }

  /* --------------------------------------------
      pushMolkkyHistory (FIN DE MATCH MÖLKKY)
      - écrit dans store.history + History (IDB)
      - redirige vers historique Mölkky
  -------------------------------------------- */
  function pushMolkkyHistory(m: any) {
    const now = Date.now();
    const id = (m as any)?.id || (m as any)?.matchId || `molkky-${now}-${Math.random().toString(36).slice(2, 8)}`;

    const rawPlayers = (m as any)?.players ?? (m as any)?.payload?.players ?? [];
    const teamAProfileIds = Array.isArray((m as any)?.teamAProfileIds)
      ? (m as any).teamAProfileIds.map((v: any) => String(v))
      : Array.isArray((m as any)?.summary?.teamAProfileIds)
      ? (m as any).summary.teamAProfileIds.map((v: any) => String(v))
      : [];
    const teamBProfileIds = Array.isArray((m as any)?.teamBProfileIds)
      ? (m as any).teamBProfileIds.map((v: any) => String(v))
      : Array.isArray((m as any)?.summary?.teamBProfileIds)
      ? (m as any).summary.teamBProfileIds.map((v: any) => String(v))
      : [];
    const players = rawPlayers.map((p: any) => {
      const pid = String(p?.id ?? "");
      const prof = safeArray(store?.profiles).find((pr) => String(pr.id) === pid);
      const teamIndex = p?.teamIndex !== undefined
        ? Number(p.teamIndex)
        : teamAProfileIds.includes(pid)
        ? 0
        : teamBProfileIds.includes(pid)
        ? 1
        : undefined;
      return {
        id: pid,
        name: p?.name ?? prof?.name ?? prof?.displayName ?? "",
        avatarUrl: p?.avatarUrl ?? prof?.avatarUrl ?? null,
        avatarDataUrl: p?.avatarDataUrl ?? prof?.avatarDataUrl ?? null,
        teamIndex,
        team: p?.team ?? (teamIndex === 0 ? "A" : teamIndex === 1 ? "B" : undefined),
      };
    });

    const summary = (m as any)?.summary ?? (m as any)?.payload?.summary ?? null;
    const cfg = (m as any)?.payload?.config ?? (m as any)?.payload?.state?.config ?? (m as any)?.config ?? null;
    const durationMs = Number((m as any)?.finishedAt ?? 0) && Number((m as any)?.createdAt ?? 0) ? Number((m as any)?.finishedAt) - Number((m as any)?.createdAt) : Number((summary as any)?.durationMs ?? 0) || 0;

    // ✅ Unified lightweight stats for StatsHub aggregation
    const unifiedStats = (() => {
      try {
        const targetScore = Number(cfg?.targetScore ?? 50) || 50;
        const winnerId = (m as any)?.winnerId || (m as any)?.payload?.winnerId || null;
        return {
          sport: "molkky",
          mode: "molkky",
          players: (players || []).map((pp: any) => ({
            id: pp.id,
            name: pp.name,
            win: winnerId ? pp.id === winnerId : false,
            score: Number(rawPlayers?.find((x: any) => x?.id === pp.id)?.score ?? 0) || 0,
            special: {
              throws: Number(rawPlayers?.find((x: any) => x?.id === pp.id)?.throws ?? 0) || 0,
              misses: Number(rawPlayers?.find((x: any) => x?.id === pp.id)?.consecutiveMisses ?? 0) || 0,
            },
          })),
          global: {
            targetScore,
            duration: durationMs,
            bounceBackTo25: !!cfg?.bounceBackTo25,
            eliminationOnThreeMiss: !!cfg?.eliminationOnThreeMiss,
          },
        };
      } catch {
        return { sport: "molkky", mode: "molkky", players: [], global: {} };
      }
    })();

    const saved: any = {
      id,
      kind: (m as any)?.kind || "molkky",
      sport: "molkky",
      status: "finished",
      players,
      winnerId: (m as any)?.winnerId || (m as any)?.payload?.winnerId || null,
      createdAt: (m as any)?.createdAt || now,
      updatedAt: now,
      summary,
      payload: { ...(m as any), players, summary, kind: (m as any)?.kind || "molkky", sport: "molkky", stats: unifiedStats },
    };

    setStore((s) => {
      const list = [...((s as any).history ?? [])];
      const i = list.findIndex((r: any) => r.id === saved.id);
      if (i >= 0) list[i] = saved;
      else list.unshift(saved);
      const next = { ...(s as any), history: list } as any;
      scheduleStorePersist(next);
      return next;
    });

    const persistPromise = persistFinishedMatchForAds(saved, "molkky");
    void persistPromise.finally(() => go("statsHub", { tab: "history" }));
  }

  /* --------------------------------------------
      pushDiceHistory (FIN DE MATCH DICE)
      - écrit dans store.history + History (IDB)
      - redirige vers l'historique global (à défaut de stats dédiées)
  -------------------------------------------- */
  function pushDiceHistory(m: any) {
    const now = Date.now();
    const id = (m as any)?.id || (m as any)?.matchId || `dice-${now}-${Math.random().toString(36).slice(2, 8)}`;

    const rawPlayers = (m as any)?.players ?? (m as any)?.payload?.players ?? [];
    const players = rawPlayers.map((p: any) => {
      const prof = safeArray(store?.profiles).find((pr) => pr.id === p?.id);
      return {
        id: p?.id,
        name: p?.name ?? prof?.name ?? "",
        avatarDataUrl: p?.avatarDataUrl ?? prof?.avatarDataUrl ?? null,
      };
    });

    const cfg = (m as any)?.payload?.config ?? (m as any)?.config ?? null;
    const summary = (m as any)?.summary ?? (m as any)?.payload?.summary ?? null;
    const durationMs = Number((m as any)?.finishedAt ?? 0) && Number((m as any)?.createdAt ?? 0)
      ? Number((m as any)?.finishedAt) - Number((m as any)?.createdAt)
      : Number((summary as any)?.durationMs ?? 0) || 0;

    const unifiedStats = (() => {
      try {
        const targetScore = Number(cfg?.targetScore ?? 100) || 100;
        const diceCount = Number(cfg?.diceCount ?? 2) || 2;
        const setsToWin = Number(cfg?.sets ?? 1) || 1;
        const winnerId = (m as any)?.winnerId || (m as any)?.payload?.winnerId || null;

        return {
          sport: "dicegame",
          mode: "dicegame",
          players: (players || []).map((pp: any) => {
            const rp = rawPlayers?.find((x: any) => x?.id === pp.id) ?? {};
            return {
              id: pp.id,
              name: pp.name,
              win: winnerId ? pp.id === winnerId : false,
              score: Number(rp?.score ?? 0) || 0,
              special: {
                setsWon: Number(rp?.setsWon ?? 0) || 0,
              },
            };
          }),
          global: {
            targetScore,
            diceCount,
            setsToWin,
            duration: durationMs,
          },
        };
      } catch {
        return { sport: "dicegame", mode: "dicegame", players: [], global: {} };
      }
    })();

    const saved: any = {
      id,
      kind: (m as any)?.kind || "dicegame",
      sport: "dicegame",
      status: "finished",
      players,
      winnerId: (m as any)?.winnerId || (m as any)?.payload?.winnerId || null,
      createdAt: (m as any)?.createdAt || now,
      updatedAt: now,
      summary,
      payload: { ...(m as any), players, summary, kind: (m as any)?.kind || "dicegame", sport: "dicegame", stats: unifiedStats },
    };

    setStore((s) => {
      const list = [...((s as any).history ?? [])];
      const i = list.findIndex((r: any) => r.id === saved.id);
      if (i >= 0) list[i] = saved;
      else list.unshift(saved);
      const next = { ...(s as any), history: list } as any;
      scheduleStorePersist(next);
      return next;
    });

    const persistPromise = persistFinishedMatchForAds(saved, "dice");

    // Pas encore de stats dédiées Dice → on ouvre l'historique global (ou Games)
    void persistPromise.finally(() => {
      try {
        go("history");
      } catch {
        go("games");
      }
    });
  }

  const handleSplashFinish = React.useCallback(() => {
    setShowSplash(false);
  }, []);

  // PERF W5: l'enrichissement de chaque match par avatar est réservé aux
  // écrans qui passent réellement memHistory à StatsHub. Il était effectué
  // auparavant sur TOUTES les routes, y compris pendant le scoring.
  const needsHistoryForStatsHub =
    (tab === "statsHub" && activeSport !== "fit") ||
    tab === "molkky_stats_history" ||
    tab === "molkky_stats_leaderboards" ||
    tab === "molkky_stats_players" ||
    tab === "molkky_stats_locals";
  const historyForUI = React.useMemo(() => {
    if (!needsHistoryForStatsHub) return [];
    return filterValidHistory(safeArray(store?.history)).map((r: any) =>
      withAvatars(r, safeArray(store?.profiles))
    );
  }, [needsHistoryForStatsHub, store?.history, store?.profiles]);

  if (showSplash) {
    return (
      <>
        <ViewerInteractiveBridgeHost {...viewerBridgeProps} />
        <SplashScreen durationMs={6500} fadeOutMs={700} allowAudioOverflow={true} onFinish={handleSplashFinish} />
      </>
    );
  }

  /* --------------------------------------------
        ROUTING SWITCH
  -------------------------------------------- */
  let page: React.ReactNode = null;

  if (loading) {
    page = (
      <div className="container" style={{ padding: 40, textAlign: "center" }}>
        Chargement...
      </div>
    );
  } else {
    switch (tab) {
      case "organization_public_shop":
        page = <OrganizationPublicShopPage organizationId={String(routeParams?.organizationId || "")} />;
        break;
      case "public_landing":
        page = <PublicLandingPage onOpenApp={() => { try { window.location.hash = "#/gameSelect"; } catch {} setTab("gameSelect"); }} />;
        break;

      case "auth_callback":
        page = <AuthCallbackRoute go={go} />;
        break;

      case "auth_start":
        // Legacy alias kept for compatibility: render the current unified auth portal.
        page = (
          <AccountStart
            onLogin={() => go("auth_v7_login")}
            onCreate={() => go("auth_v7_signup")}
            onForgot={() => go("auth_forgot")}
            onLocal={() => go("profiles", { view: "me", autoCreate: true, localOnly: true })}
          />
        );
        break;

      case "auth_v7_login":
        page = <AuthV7Login go={go} />;
        break;

      case "auth_v7_signup":
        page = <AuthV7Signup go={go} />;
        break;

      case "auth_reset":
        page = <AuthResetRoute go={go} />;
        break;

      case "account_start":
        page = (
          <AccountStart
            onLogin={() => go("auth_v7_login")}
            onCreate={() => go("auth_v7_signup")}
            onForgot={() => go("auth_forgot")}
            onLocal={() => go("profiles", { view: "me", autoCreate: true, localOnly: true })}
          />
        );
        break;

      case "auth_forgot":
        page = <AuthForgotRoute go={go} />;
        break;

      case "gameSelect":
        page = <GameSelect go={go} />;
        break;

      // ✅ HOME = SPORT-AWARE (runtime-safe)
      // IMPORTANT: on utilise activeSport (et non uniquement sportContext) pour éviter le bug "Settings -> Fléchettes -> Home Pétanque".
      case "home":
        page =
          isPrecisionSport(activeSport) ? (
            <PrecisionSportPage sport={activeSport} section="home" store={store} go={go} />
          ) : activeSport === "tossit" ? (
            <TossitHome store={store} update={update} go={go} />
          ) : activeSport === "petanque" ? (
            <PetanqueHome store={store} update={update} go={go} />
          ) : activeSport === "molkky" ? (
            <MolkkyHome store={store} update={update} go={go} />
          ) : activeSport === "dicegame" ? (
            <DiceHome store={store} update={update} go={go} />
          ) : activeSport === "foot" ? (
            <Home
              store={store}
              update={update}
              go={go}
              activeSport={activeSport}
              onConnect={() => go("profiles", { view: "me", autoCreate: true })}
            />
          ) : activeSport === "babyfoot" ? (
            <BabyFootHome store={store} update={update} go={go} />
          ) : activeSport === "pingpong" ? (
            <PingPongHome store={store} update={update} go={go} />
          ) : activeSport === "running" ? (
            <RunningHome store={store} go={go} />
          ) : activeSport === "fit" ? (
            <FitPerfHome store={store} go={go} />
          ) : activeSport === "esports" && isEsportsEnabledForCurrentRuntime() ? (
            <EsportsHub store={store} go={go} section="overview" />
          ) : (
            <Home store={store} update={update} go={go} onConnect={() => go("profiles", { view: "me", autoCreate: true })} />
          );
        break;

      // ✅ GAMES = sport-aware (runtime-safe)
      case "games": {
        const precisionSport = isPrecisionSport(sportFromCtx) ? sportFromCtx : isPrecisionSport(activeSport) ? activeSport : null;
        page =
          precisionSport ? (
            <PrecisionSportPage sport={precisionSport} section={precisionGamesSection(routeParams?.precisionSection)} returnSection={routeParams?.precisionReturn} variant={routeParams?.bowlingVariant} axeMode={routeParams?.axeVariant} store={store} go={go} />
          ) : activeSport === "tossit" ? (
            <TossitMenu go={go} />
          ) : activeSport === "petanque" ? (
            <PetanqueMenuGames go={go} />
          ) : activeSport === "molkky" ? (
            <MolkkyMenuGames go={go} />
          ) : activeSport === "dicegame" ? (
            <DiceMenuGames go={go} />
          ) : activeSport === "foot" ? (
            <FootMenuGames go={go} store={store} params={routeParams} />
          ) : activeSport === "babyfoot" ? (
            <BabyFootMenuGames go={go} store={store} params={routeParams} />
          ) : activeSport === "pingpong" ? (
            <PingPongMenuGames go={go} />
          ) : activeSport === "running" ? (
            <RunningModule go={go} store={store} params={routeParams} />
          ) : activeSport === "fit" ? (
            <FitPerfModule go={go} store={store} params={routeParams} />
          ) : activeSport === "esports" && isEsportsEnabledForCurrentRuntime() ? (
            <EsportsHub store={store} go={go} section="games" />
          ) : (
            <Games setTab={(t: any, p?: any) => go(t, p)} params={routeParams} />
          );
        break;
      }

      case "esports_rooms":
        page = activeSport === "esports" && isEsportsEnabledForCurrentRuntime() ? (
          <EsportsHub store={store} go={go} section="rooms" />
        ) : (
          <GameSelect go={go} />
        );
        break;

      case "esports_matches":
        page = activeSport === "esports" && isEsportsEnabledForCurrentRuntime() ? (
          <EsportsHub store={store} go={go} section="matches" />
        ) : (
          <GameSelect go={go} />
        );
        break;

      case "esports_tournaments":
        page = activeSport === "esports" && isEsportsEnabledForCurrentRuntime() ? (
          <EsportsHub store={store} go={go} section="tournaments" />
        ) : (
          <GameSelect go={go} />
        );
        break;

      case "esports_profile":
        page = activeSport === "esports" && isEsportsEnabledForCurrentRuntime() ? (
          <EsportsHub store={store} go={go} section="profile" />
        ) : (
          <GameSelect go={go} />
        );
        break;

      case "esports_stats":
        page = activeSport === "esports" && isEsportsEnabledForCurrentRuntime() ? (
          <EsportsHub store={store} go={go} section="stats" />
        ) : (
          <GameSelect go={go} />
        );
        break;

      case "agenda":
        page = <MultisportAgendaPage go={go} params={routeParams} />;
        break;

      case "running_plan":
        page = activeSport === "running" ? (
          <RunningPlanCenter go={go} params={routeParams} />
        ) : (
          <Home store={store} update={update} go={go} onConnect={() => go("profiles", { view: "me", autoCreate: true })} />
        );
        break;

      case "fit_plan":
        page = activeSport === "fit" ? (
          <FitPerfPlan go={go} />
        ) : (
          <Home store={store} update={update} go={go} onConnect={() => go("profiles", { view: "me", autoCreate: true })} />
        );
        break;

      case "cast_join":
        page = <CastJoinPage go={go} />;
        break;

      case "cast_host":
        page = <CastHostPage go={go} initialTab={(routeParams as any)?.screenTab} />;
        break;

      case "cast_room":
        page = <CastScreen go={go} roomId={(routeParams as any)?.roomId} />;
        break;

      case "viewer_host":
        page = <ViewerHost go={go} />;
        break;

      case "viewer_join":
        page = <ViewerJoin go={go} />;
        break;

      case "viewer_display":
        page = <ViewerDisplay go={go} sessionId={(routeParams as any)?.sessionId} />;
        break;

      // TOSSIT — sport indépendant et historique canonique (non mélangé avec DARTS).
      case "tossit_config":
        page = <TossitConfig go={go} params={routeParams} store={store} />;
        break;
      case "tossit_play":
        page = <TossitPlay go={go} params={routeParams} onFinish={(m: any) => pushHistory(m as any, { navigate: false })} />;
        break;
      case "tossit_stats":
        page = <TossitStats go={go} />;
        break;

      // ✅ NEW (OBLIGATOIRE): Pétanque menu/config/play (snake_case)
      case "petanque_menu":
        page = <PetanqueMenuGames go={go} />;
        break;

      case "petanque_config":
        page = <PetanqueConfig go={go} params={routeParams} store={store} />;
        break;

      case "petanque_play":
        page = <PetanquePlay go={go} params={routeParams} store={store} onFinish={(m: any) => pushPetanqueHistory(m)} />;
        break;


      // ✅ FOOT (sport football) — séparé du mode darts "football"
      case "foot_menu":
        page = <FootMenuGames go={go} store={store} params={routeParams} />;
        break;

      case "foot_config":
        page = <FootConfig go={go} params={routeParams} store={store} />;
        break;

      case "foot_play":
        page = <FootPlay go={go} params={routeParams} onFinish={(m: any) => pushHistory(enrichOnlineMatchForHistory(m, "foot", routeParams))} />;
        break;

      // ✅ NEW: Baby-Foot flow (LOCAL)
      case "babyfoot_menu":
        page = <BabyFootMenuGames go={go} store={store} params={routeParams} />;
        break;

      case "babyfoot_config":
        page = <BabyFootConfig go={go} params={routeParams} store={store} />;
        break;

      case "babyfoot_league":
        page = <BabyFootLeagueHome go={go} store={store} params={routeParams} />;
        break;

      case "babyfoot_play":
        page = <BabyFootPlay go={go} params={routeParams} onFinish={(m: any) => pushBabyFootHistory(m)} />;
        break;

      case "babyfoot_end":
        page = <BabyFootEndPage go={go} store={store} params={routeParams} />;
        break;

// ✅ NEW: Teams Baby-Foot (CRUD local)
case "babyfoot_teams":
  page = <BabyFootTeams go={go} params={routeParams} />;
  break;

case "babyfoot_team_edit":
  page = <BabyFootTeamEdit go={go} params={routeParams} />;
  break;


      // ✅ NEW: Ping-Pong flow (LOCAL)
      case "pingpong_menu":
        page = <PingPongMenuGames go={go} />;
        break;

      case "pingpong_config":
        page = <PingPongConfig go={go} params={routeParams} store={store} />;
        break;

      case "pingpong_play":
        page = <PingPongPlay go={go} params={routeParams} onFinish={(m: any) => pushPingPongHistory(m)} />;
        break;

      case "pingpong_training":
        page = <PingPongTraining go={go} params={routeParams} />;
        break;

      // ✅ NEW: MÖLKKY flow (LOCAL)
      case "molkky_menu":
        page = <MolkkyMenuGames go={go} />;
        break;

      case "molkky_config":
        page = <MolkkyConfig go={go} params={routeParams} store={store} />;
        break;

      case "molkky_play":
        page = <MolkkyPlay go={go} params={routeParams} onFinish={(m: any) => pushMolkkyHistory(m)} />;
        break;

      // ✅ NEW: DICE flow (LOCAL)
      case "dice_menu":
        page = <DiceMenuGames go={go} />;
        break;

      case "dice_config":
        page = <DiceConfig go={go} params={routeParams} store={store} />;
        break;

      case "dice_play":
        page = <DicePlay go={go} params={routeParams} onFinish={(m: any) => pushDiceHistory(m)} />;
        break;

      case "dice_yams_config":
        page = <DiceYamsConfig go={go} params={routeParams} store={store} />;
        break;

      case "dice_yams_play":
        page = <DiceYamsPlay go={go} params={routeParams} onFinish={(m: any) => pushDiceHistory(m)} />;
        break;

      case "dice_farkle_config":
        page = <DiceFarkleConfig go={go} params={routeParams} store={store} />;
        break;

      case "dice_421_config":
        page = <Dice421Config go={go} params={routeParams} store={store} />;
        break;

      case "dice_poker_config":
        page = <DicePokerConfig go={go} params={routeParams} store={store} />;
        break;

      case "dice_soon_play":
        page = <DiceSoonPlay go={go} params={routeParams} />;
        break;

      // ✅ MÖLKKY — STATS ROUTES
      case "molkky_stats":
        page = <StatsShell store={store} go={go} sportOverride={activeSport} />;
        break;

      case "molkky_stats_history":
        page = (
          <StatsHub go={go} tab="stats" memHistory={historyForUI} mode="locals" initialStatsSubTab="history" sportOverride={activeSport} />
        );
        break;

      case "molkky_stats_leaderboards":
        page = (
          <StatsHub go={go} tab="stats" memHistory={historyForUI} mode="locals" initialStatsSubTab="leaderboards" sportOverride={activeSport} />
        );
        break;

      case "molkky_stats_players":
        page = (
          <StatsHub
            go={go}
            sportOverride={activeSport}
            tab="stats"
            memHistory={historyForUI}
            mode="active"
            initialPlayerId={routeParams?.initialPlayerId ?? store.activeProfileId ?? null}
            playerId={routeParams?.playerId ?? store.activeProfileId ?? null}
            initialStatsSubTab="dashboard"
          />
        );
        break;

      case "molkky_stats_locals":
        page = (
          <StatsHub go={go} tab="stats" memHistory={historyForUI} mode="locals" initialStatsSubTab="dashboard" />
        );
        break;

      // ✅ NEW: Teams Pétanque (CRUD local)
      case "petanque_teams":
        page = <PetanqueTeams go={go} params={routeParams} />;
        break;

      case "petanque_team_edit":
        page = <PetanqueTeamEdit go={go} params={routeParams} />;
        break;

      // (legacy / existing) — on laisse en place pour compat
      case "petanque.menu":
        page = <PetanqueMenuGames go={go} />;
        break;

      case "petanque.config":
        page = <PetanqueConfig go={go} params={routeParams} store={store} />;
        break;

      case "petanque.play":
        page = <PetanquePlay go={go} params={routeParams} store={store} onFinish={(m: any) => pushPetanqueHistory(m)} />;
        break;

      case "petanque_tournaments":
         page = <PetanqueTournamentsHome go={go} />;
         break;
        
      case "petanque_tournament_create":
         page = <PetanqueTournamentCreate go={go} />;
         break;
        
      case "petanque_tournament_view":
         page = <PetanqueTournamentView go={go} params={routeParams} />;
        break;
        
      case "petanque_tournament_match_score":
         page = <PetanqueTournamentMatchScore go={go} params={routeParams} />;
        break;  

      case "profiles":
        page = (
          <Profiles
            store={store}
            update={update}
            setProfiles={setProfiles}
            go={go}
            params={routeParams}
            autoCreate={!!routeParams?.autoCreate}
            sport={activeSport as any} // ✅ runtime-safe
          />
        );
        break;

      case "profiles_bots":
        page = <ProfilesBots store={store} go={go} />;
        break;

      case "friends":
        if (isPrecisionSport(activeSport)) { page = <PrecisionSportPage sport={activeSport} section="home" store={store} go={go}/>; break; }
        page = <FriendsPage store={store} update={update} go={go} />;
        break;

      case "online":
        if (isPrecisionSport(activeSport)) { page = <PrecisionSportPage sport={activeSport} section="home" store={store} go={go}/>; break; }
        page = <FriendsPage store={store} update={update} go={go} initialOnlineTab={routeParams?.tab as any} />;
        break;

      case "online_clubs":
        if (isPrecisionSport(activeSport)) { page = <PrecisionSportPage sport={activeSport} section="home" store={store} go={go}/>; break; }
        page = <FriendsPage store={store} update={update} go={go} initialOnlineTab="clubs" />;
        break;

      case "messages":
        page = <MessagesPage store={store} update={update} go={go} params={routeParams} />;
        break;

      case "live":
        page = <SportLiveHub go={go} onBack={() => { const previous = liveReturnRouteRef.current; go(previous?.tab && previous.tab !== "live" ? previous.tab : "home", previous?.params); }} />;
        break;

      case "spectator":
        page = <SpectatorPage store={store} update={update} go={go} />;
        break;

      case "settings":
        page = <Settings go={go} params={routeParams} />;
        break;

      case "user_guide":
        page = <UserGuide go={go} params={routeParams} />;
        break;

      case "organizations":
        page = <OrganizationsPage go={go} params={routeParams} />;
        break;

      case "organization_home":
        page = <OrganizationsPage go={go} params={{ ...(routeParams || {}), organizationId: routeParams?.organizationId || activeOrganizationId, workspaceMode: true, view: "home" }} />;
        break;
      case "organization_more":
        page = <OrganizationsPage go={go} params={{ ...(routeParams || {}), organizationId: routeParams?.organizationId || activeOrganizationId, workspaceMode: true, view: "more" }} />;
        break;
      case "organization_calendar":
        page = <OrganizationsPage go={go} params={{ ...(routeParams || {}), organizationId: routeParams?.organizationId || activeOrganizationId, workspaceMode: true, view: "calendar" }} />;
        break;
      case "organization_members":
        page = <OrganizationsPage go={go} params={{ ...(routeParams || {}), organizationId: routeParams?.organizationId || activeOrganizationId, workspaceMode: true, view: "members" }} />;
        break;
      case "organization_teams":
        page = <OrganizationsPage go={go} params={{ ...(routeParams || {}), organizationId: routeParams?.organizationId || activeOrganizationId, workspaceMode: true, view: "groups" }} />;
        break;
      case "organization_competitions":
        page = <OrganizationsPage go={go} params={{ ...(routeParams || {}), organizationId: routeParams?.organizationId || activeOrganizationId, workspaceMode: true, view: "competitions" }} />;
        break;
      case "organization_stats":
        page = <OrganizationsPage go={go} params={{ ...(routeParams || {}), organizationId: routeParams?.organizationId || activeOrganizationId, workspaceMode: true, view: "stats" }} />;
        break;
      case "organization_communication":
        page = <OrganizationsPage go={go} params={{ ...(routeParams || {}), organizationId: routeParams?.organizationId || activeOrganizationId, workspaceMode: true, view: "communication" }} />;
        break;
      case "organization_federations":
        page = <OrganizationsPage go={go} params={{ ...(routeParams || {}), organizationId: routeParams?.organizationId || activeOrganizationId, workspaceMode: true, view: "federations" }} />;
        break;
      case "organization_venue":
        page = <OrganizationsPage go={go} params={{ ...(routeParams || {}), organizationId: routeParams?.organizationId || activeOrganizationId, workspaceMode: true, view: "venue" }} />;
        break;
      case "organization_venue_scan":
        page = <OrganizationVenueLandingPage go={go} params={routeParams} />;
        break;
      case "organization_venue_board":
        page = <OrganizationVenueBoardPage params={routeParams} />;
        break;
      case "organization_admin":
        page = <OrganizationsPage go={go} params={{ ...(routeParams || {}), organizationId: routeParams?.organizationId || activeOrganizationId, workspaceMode: true, view: "admin" }} />;
        break;

      // ✅ STATS (sport-aware) — même onglet BottomNav "stats"
      // Pétanque => PetanqueStatsShell (UI identique StatsShell + ONLINE/TRAINING masqués)
      case "stats":
        page =
          isPrecisionSport(activeSport) ? (
            <PrecisionSportPage sport={activeSport} section="stats" store={store} go={go} />
          ) : activeSport === "tossit" ? (
            <TossitStats go={go} />
          ) : activeSport === "petanque" ? (
            <PetanqueStatsShell store={store} go={go} />
          ) : activeSport === "molkky" ? (
            // ✅ IMPORTANT: même structure que DartsCounter (StatsShell -> StatsHub)
            // Le contenu s'adapte dans StatsHub selon le sport actif.
            <StatsShell store={store} go={go} sportOverride={activeSport} />
          ) : activeSport === "babyfoot" ? (
            <BabyFootStatsShell store={store} go={go} />
          ) : activeSport === "pingpong" ? (
            <PingPongStatsShell store={store} go={go} />
          ) : activeSport === "running" ? (
            <RunningStatsPage go={go} params={routeParams} />
          ) : activeSport === "fit" ? (
            <StatsShell store={store} go={go} sportOverride={activeSport} />
          ) : activeSport === "esports" && isEsportsEnabledForCurrentRuntime() ? (
            <EsportsHub store={store} go={go} section="stats" />
          ) : (
            <StatsShell store={store} go={go} sportOverride={activeSport} />
          );
        break;

      // ✅ PÉTANQUE — STATS ROUTES (pages dédiées)
      case "petanque_stats_players":
        page = <PetanqueStatsPlayersPage store={store} go={go} params={routeParams} />;
        break;

      case "petanque_stats_teams":
        page = <PetanqueStatsTeamsPage store={store} go={go} params={routeParams} />;
        break;

      case "petanque_stats_leaderboards":
        page = <PetanqueStatsLeaderboardsPage store={store} go={go} params={routeParams} />;
        break;

      case "petanque_stats_matches":
        page = <PetanqueStatsMatchesPage store={store} go={go} params={routeParams} />;
        break;

      case "petanque_stats_history":
        page = <PetanqueStatsHistoryPage store={store} go={go} params={routeParams} />;
        break;

      // ✅ BABY-FOOT — STATS/HISTORY (LOCAL)
      case "babyfoot_stats_history":
        page = (
          <BabyFootStatsHistoryPage
            store={store}
            go={go}
            params={routeParams}
            onImportBabyFootHistory={(records: any[]) => {
              const imported = Array.isArray(records) ? records.filter(Boolean) : [];
              if (!imported.length) return;
              setStore((s) => {
                const list = [...(((s as any).history ?? []) as any[])];
                for (const rec of imported) {
                  const id = String(rec?.id || rec?.matchId || rec?.payload?.id || rec?.payload?.matchId || "").trim();
                  if (!id) continue;
                  const normalized = { ...rec, id, matchId: id, kind: "babyfoot", sport: "babyfoot", status: rec?.status || "finished" };
                  const index = list.findIndex((row: any) => String(row?.id || row?.matchId || row?.payload?.id || row?.payload?.matchId || "") === id);
                  if (index >= 0) list[index] = normalized;
                  else list.unshift(normalized);
                }
                const next = { ...(s as any), history: list } as any;
                scheduleStorePersist(next);
                return next;
              });
            }}
          />
        );
        break;

      // ✅ BABY-FOOT — CENTRE DE STATISTIQUES (UI type Darts Counter)
      case "babyfoot_stats_center":
        page = <BabyFootStatsCenterPage store={store} go={go} params={routeParams} />;
        break;

      // ✅ BABY-FOOT — STATS ÉQUIPES DÉTAILLÉES
      case "babyfoot_stats_teams":
        page = <BabyFootStatsTeamsPage store={store} go={go} params={routeParams} />;
        break;

      // ✅ PING-PONG — STATS/HISTORY (LOCAL)
      case "pingpong_stats_history":
        page = <PingPongStatsHistoryPage store={store} go={go} params={routeParams} />;
        break;

      case "pingpong_match_detail":
        page = <PingPongMatchDetail store={store} go={go} params={routeParams} />;
        break;

      case "challenge_perfect_segments":
        page = <PerfectSegmentsChallengePage store={store} go={go} params={routeParams} onSave={(m:any)=>pushHistory(m,{navigate:false,confirmPersistence:true,suppressFailureAlert:true})} />;
        break;

      case "training_perfect_segments":
        page = <PerfectSegmentsTrainingPage key={`perfect-training-${routeParams?.profileId||""}-${routeParams?.variant||""}`} store={store} go={go} params={routeParams} onSave={(m:any)=>pushHistory(m,{navigate:false,confirmPersistence:true,suppressFailureAlert:true})} />;
        break;

      case "perfect_segments":
        page = <PerfectSegmentsPage key={`perfect-${routeParams?.profileId||""}-${routeParams?.dartSetId||""}-${routeParams?.returnTo||""}`} store={store} go={go} params={routeParams} />;
        break;

      case "statsHub":
        if (activeSport === "axethrowing" && routeParams?.tab === "history") { page=<AxeArchive store={store} go={go} params={routeParams}/>; break; }
        if (activeSport === "bowling" && routeParams?.tab === "history") {
          page=<BowlingTenpinHistory store={store} go={go} sportOverride="bowling" initialFilter={routeParams?.initialFilter}/>;
          break;
        }
        if (activeSport === "bowling" && (routeParams?.playerId || routeParams?.initialPlayerId)) {
          page=<BowlingTenpinStats store={store} go={go} params={{...routeParams,playerId:routeParams?.playerId??routeParams?.initialPlayerId}}/>;
          break;
        }
        if (isPrecisionSport(activeSport)) {
          page = <PrecisionSportPage sport={activeSport} section="stats" store={store} go={go} />;
          break;
        }
        page = activeSport === "fit" ? (
          <FitPerfStatsPage go={go} params={routeParams} store={store} />
        ) : (
          <StatsHub
            go={go}
            sportOverride={activeSport}
            tab={(routeParams?.tab as any) ?? "stats"}
            memHistory={historyForUI}
            mode={routeParams?.mode}
            initialPlayerId={routeParams?.initialPlayerId ?? null}
            initialStatsSubTab={routeParams?.initialStatsSubTab}
            playerId={routeParams?.playerId ?? null}
          />
        );
        break;

      case "stats_online":
        page = <StatsOnline />;
        break;

      case "cricket_stats":
        page = <StatsCricket profiles={store.profiles} activeProfileId={routeParams?.profileId ?? store.activeProfileId ?? null} />;
        break;

      case "cricket_match_detail":
        page = <CricketMatchDetail store={store} go={go} params={routeParams} />;
        break;

      case "statsDetail":
        page = <StatsDetailRoute store={store} go={go} params={routeParams} />;
        break;

      case "x01_records":
        page = <X01RecordsPage store={store} go={go} profileId={routeParams?.profileId}/>;
        break;

      case "stats_leaderboards":
        page = <StatsLeaderboardsPage store={store} go={go} />;
        break;

      case "sync_center":
      case "storage_vault":
        page = <StorageVaultPage go={go} />;
        break;

        case "tournaments": {
          if (isPrecisionSport(activeSport)) {
            page = <PrecisionSportPage sport={activeSport} section="competitions" store={store} go={go} competitionId={routeParams?.precisionCompetitionId} />;
            break;
          }
          const sportLc = String((routeParams as any)?.forceMode || activeSport || "darts").toLowerCase();
          page = (
            <TournamentsHome
              store={store}
              go={go}
              update={update}
              source="local"
              params={{ ...(routeParams as any), forceMode: sportLc, source: "local" }}
            />
          );
          break;
        }

        case "tournament_list": {
        if (isPrecisionSport(activeSport)) { page = <PrecisionSportPage sport={activeSport} section="competitions" store={store} go={go}/>; break; }
          const sportLc = String((routeParams as any)?.forceMode || activeSport || "darts").toLowerCase();
          const sourceRaw = String((routeParams as any)?.source || "local").toLowerCase();
          const source = sourceRaw === "online" ? "online" : sourceRaw === "all" ? "all" : "local";
          page = (
            <TournamentsList
              store={store}
              go={go}
              update={update}
              source={source as any}
              params={{ ...(routeParams as any), forceMode: sportLc }}
            />
          );
          break;
        }

      case "tournament_create":
        if (isPrecisionSport(activeSport)) { page = <PrecisionSportPage sport={activeSport} section="competitions" store={store} go={go}/>; break; }
        page = <TournamentCreate store={store} go={go} params={routeParams} />;
        break;


      case "tournament_compose_teams":
        if (isPrecisionSport(activeSport)) { page = <PrecisionSportPage sport={activeSport} section="competitions" store={store} go={go}/>; break; }
        page = <TournamentComposeTeams store={store} go={go} params={routeParams} />;
        break;

      case "tournament_view": {
        if (isPrecisionSport(activeSport)) { page = <PrecisionSportPage sport={activeSport} section="competitions" store={store} go={go}/>; break; }
        const id = String(routeParams?.id ?? routeParams?.tournamentId ?? routeParams?.tid ?? "");
        page = <TournamentView store={store} go={go} id={id} sharedEntry={Boolean(routeParams?.sharedEntry)} />;
        break;
      }

      case "tournament_match_play": {
        if (isPrecisionSport(activeSport)) { page = <PrecisionSportPage sport={activeSport} section="competitions" store={store} go={go}/>; break; }
        const tournamentId = String(routeParams?.tournamentId ?? routeParams?.id ?? routeParams?.tid ?? "");
        const matchId = String(routeParams?.matchId ?? "");

        if (!tournamentId || !matchId) {
          page = (
            <div style={{ padding: 16 }}>
              <button onClick={() => go("tournaments")}>← Retour</button>
              <p>Paramètres manquants (tournamentId/matchId).</p>
            </div>
          );
          break;
        }

        page = <TournamentMatchPlay store={store} go={go} params={{ tournamentId, matchId }} />;
        break;
      }

      case "tournament_match_result": {
        const tournamentId = String(routeParams?.tournamentId ?? routeParams?.id ?? routeParams?.tid ?? "");
        const matchId = String(routeParams?.matchId ?? "");
        const historyMatchId = String(routeParams?.historyMatchId ?? "");
        const phaseLabel = String(routeParams?.phaseLabel ?? "");

        page = <TournamentMatchResult go={go} params={{ tournamentId, matchId, historyMatchId, phaseLabel }} />;
        break;
      }

      case "tournament_roadmap":
        page = <TournamentRoadmap go={go} />;
        break;

      case "x01setup": {
        const isOnlineSetup = !!routeParams?.online || !!routeParams?.lobbyCode;
        const lobbyCode = routeParams?.lobbyCode ? String(routeParams.lobbyCode).toUpperCase() : null;
        const lobbyId = routeParams?.lobbyId ?? null;
        const onlineMode = routeParams?.onlineMode || "x01";
        const settingsFromLobby = (routeParams?.settings || {}) as any;
        const defaultStartRaw = Number(settingsFromLobby?.start || getX01DefaultStart(store));
        const defaultStart: 301 | 501 | 701 | 901 =
          defaultStartRaw === 301 || defaultStartRaw === 501 || defaultStartRaw === 701 || defaultStartRaw === 901
            ? (defaultStartRaw as 301 | 501 | 701 | 901)
            : getX01DefaultStart(store);
        const defaultDoubleOut =
          typeof settingsFromLobby?.doubleOut === "boolean" ? settingsFromLobby.doubleOut : getX01DefaultDoubleOut(store);

        const normalizeX01V3ModeFromSetup = (value: any, fallback: "simple" | "double" | "master" = "simple") => {
          const raw = String(value || "").trim().toLowerCase();
          if (raw === "single" || raw === "simple") return "simple" as const;
          if (raw === "double") return "double" as const;
          if (raw === "master") return "master" as const;
          return fallback;
        };

        const normalizeX01V3Count = (value: any, fallback: 1 | 3 | 5 | 7 | 9 | 11 | 13 = 1) => {
          const n = Number(value);
          return n === 1 || n === 3 || n === 5 || n === 7 || n === 9 || n === 11 || n === 13 ? (n as any) : fallback;
        };

        const routePlayersRaw = Array.isArray(routeParams?.players) ? routeParams.players : [];
        const onlineProfilesForSetup = routePlayersRaw
          .map((player: any) => {
            const id = String(player?.id || player?.userId || player?.user_id || player?.profileId || "").trim();
            const name = String(player?.name || player?.displayName || player?.nickname || "Joueur").trim();
            if (!id) return null;
            return {
              ...(player || {}),
              id,
              name: name || "Joueur",
              avatarDataUrl: player?.avatarDataUrl || player?.avatar_data_url || player?.avatarUrl || player?.avatar_url || player?.avatar || null,
            };
          })
          .filter(Boolean);
        const profilesForSetup = isOnlineSetup && onlineProfilesForSetup.length > 0 ? onlineProfilesForSetup : store.profiles;

        page = (
          <X01Setup
            profiles={profilesForSetup}
            initialPlayers={isOnlineSetup ? onlineProfilesForSetup : undefined}
            initialPlayerIds={isOnlineSetup ? onlineProfilesForSetup.map((player: any) => String(player.id)) : undefined}
            defaults={{ start: defaultStart, doubleOut: defaultDoubleOut }}
            onCancel={() =>
              isOnlineSetup && lobbyCode
                ? go("x01_online_setup", { ...(routeParams || {}), lobbyCode, lobbyId, online: true, onlineMode })
                : go("games")
            }
            onStart={async (opts) => {
              const orderedPlayerIds = store.settings.randomOrder ? opts.playerIds.slice().sort(() => Math.random() - 0.5) : opts.playerIds;
              const profilesIndex = new Map<string, any>();
              [...onlineProfilesForSetup, ...profilesForSetup, ...(Array.isArray(store.profiles) ? store.profiles : [])].forEach((profile: any) => {
                const id = String(profile?.id || profile?.userId || profile?.profileId || "").trim();
                if (id && !profilesIndex.has(id)) profilesIndex.set(id, profile);
              });
              const selectedProfilesForPlay = orderedPlayerIds
                .map((id) => profilesIndex.get(String(id)))
                .filter(Boolean);

              const nextConfig = {
                playerIds: orderedPlayerIds,
                players: selectedProfilesForPlay,
                playerProfiles: selectedProfilesForPlay,
                start: opts.start,
                doubleOut: opts.doubleOut,
                outMode: opts.outMode,
                inMode: opts.inMode,
                doubleIn: opts.doubleIn,
                setsToWin: opts.setsToWin,
                legsPerSet: opts.legsPerSet,
                randomOrder: opts.randomOrder,
              };

              const nextConfigV3 = {
                id: `x01v3-online-${Date.now()}`,
                mode: "x01",
                online: isOnlineSetup,
                onlineMode: "x01",
                lobbyCode,
                lobbyId,
                startScore: opts.start,
                start: opts.start,
                inMode: normalizeX01V3ModeFromSetup(opts.inMode),
                outMode: normalizeX01V3ModeFromSetup(opts.outMode, opts.doubleOut ? "double" : "simple"),
                doubleIn: !!opts.doubleIn,
                doubleOut: !!opts.doubleOut,
                gameMode: selectedProfilesForPlay.length <= 1 ? "solo" : "multi",
                matchMode: selectedProfilesForPlay.length <= 1 ? "solo" : "multi",
                players: selectedProfilesForPlay.map((profile: any) => {
                  const avatar =
                    profile?.avatarDataUrl ||
                    profile?.avatar_data_url ||
                    profile?.avatarUrl ||
                    profile?.avatar_url ||
                    profile?.avatar ||
                    null;
                  return {
                    ...(profile || {}),
                    id: String(profile?.id || profile?.userId || profile?.profileId || ""),
                    profileId: String(profile?.id || profile?.userId || profile?.profileId || ""),
                    name: String(profile?.name || profile?.displayName || profile?.nickname || "Joueur"),
                    avatar,
                    avatarDataUrl: avatar,
                    isOnlinePlayer: isOnlineSetup,
                    role: profile?.role || "player",
                  };
                }),
                teams: null,
                legsPerSet: normalizeX01V3Count(opts.legsPerSet, 1),
                setsToWin: normalizeX01V3Count(opts.setsToWin, 1),
                serveMode: opts.randomOrder ? "random" : "alternate",
                scoringSource: "manual",
                audio: { crowdAmbienceEnabled: opts.crowdAmbienceEnabled === true },
                createdAt: Date.now(),
              };

              setX01Config(nextConfig);
              setX01ConfigV3(nextConfigV3);

              const fresh = Date.now();
              const nextParams = isOnlineSetup
                ? {
                    resumeId: null,
                    fresh,
                    online: true,
                    onlineMode,
                    lobbyCode,
                    lobbyId,
                    players: selectedProfilesForPlay,
                    config: nextConfigV3,
                    x01ConfigV3: nextConfigV3,
                    from: "x01_online_config",
                  }
                : { resumeId: null, fresh, config: nextConfigV3 };

              if (isOnlineSetup && lobbyCode) {
                try {
                  await onlineApi.startMatch({
                    lobbyCode,
                    initialState: {
                      mode: "x01",
                      onlineMode: "x01",
                      lobbyCode,
                      lobbyId,
                      config: nextConfigV3,
                      x01ConfigV3: nextConfigV3,
                      legacyConfig: nextConfig,
                      playerIds: orderedPlayerIds,
                      players: selectedProfilesForPlay,
                      playerProfiles: selectedProfilesForPlay,
                      startedAt: new Date().toISOString(),
                      source: "x01setup_v3",
                    },
                  });
                } catch (error: any) {
                  console.warn("[ONLINE:X01] startMatch failed", error?.message || error);
                  window.alert(error?.message || "Impossible de lancer le match online. Vérifie que tu es l’hôte et que tous les joueurs sont prêts.");
                  return;
                }
              }

              go("x01_play_v3", nextParams);
            }}
          />
        );
        break;
      }

      case "x01_online_setup": {
        const activeProfile = store.profiles.find((p) => p.id === store.activeProfileId) ?? store.profiles[0] ?? null;
        const lobbyCode = routeParams?.lobbyCode ?? null;

        if (!activeProfile) {
          page = (
            <div className="container" style={{ padding: 16 }}>
              <p style={{ marginBottom: 8 }}>Aucun profil local n’est configuré pour lancer une manche online.</p>
              <button
                onClick={() => go("profiles", { view: "me", autoCreate: true })}
                style={{
                  borderRadius: 999,
                  padding: "8px 12px",
                  border: "none",
                  fontWeight: 800,
                  fontSize: 13,
                  background: "linear-gradient(180deg,#ffc63a,#ffaf00)",
                  color: "#1b1508",
                  cursor: "pointer",
                }}
              >
                Créer / choisir un profil
              </button>
            </div>
          );
          break;
        }

        const storeForOnline: Store = { ...store, activeProfileId: activeProfile.id } as Store;
        page = <X01OnlineSetup store={storeForOnline} go={go} params={{ ...(routeParams || {}), lobbyCode }} />;
        break;
      }

      case "x01": {
        const isResume = !!routeParams?.resumeId;
        const isOnline = !!routeParams?.online;

        let effectiveConfig = x01Config;

        const normalizeX01PlayMode = (value: any, fallback: "single" | "double" | "master" = "single") => {
          const raw = String(value || "").trim().toLowerCase();
          if (raw === "simple" || raw === "single") return "single" as const;
          if (raw === "double") return "double" as const;
          if (raw === "master") return "master" as const;
          return fallback;
        };

        const normalizePlayProfile = (profile: any) => {
          const id = String(profile?.id || profile?.userId || profile?.user_id || profile?.profileId || "").trim();
          if (!id) return null;
          const name = String(profile?.name || profile?.displayName || profile?.nickname || profile?.label || "Joueur").trim() || "Joueur";
          const avatar =
            profile?.avatarDataUrl ||
            profile?.avatar_data_url ||
            profile?.avatarUrl ||
            profile?.avatar_url ||
            profile?.avatar ||
            null;
          return { ...(profile || {}), id, name, avatar, avatarDataUrl: avatar };
        };

        const safeStoreProfiles = Array.isArray(store?.profiles) ? store.profiles : [];
        const routePlayers = Array.isArray(routeParams?.players) ? routeParams.players : [];

        if (!effectiveConfig && isOnline && !isResume) {
          const activeProfile = safeStoreProfiles.find((p: any) => p.id === store.activeProfileId) ?? safeStoreProfiles[0] ?? null;
          const startDefault = getX01DefaultStart(store);
          const start =
            startDefault === 301 || startDefault === 501 || startDefault === 701 || startDefault === 901 ? startDefault : 501;
          const fallbackProfiles = routePlayers.length ? routePlayers : activeProfile ? [activeProfile] : [];
          const fallbackPlayers = fallbackProfiles.map(normalizePlayProfile).filter(Boolean);

          effectiveConfig = {
            start,
            doubleOut: store.settings.doubleOut,
            playerIds: fallbackPlayers.map((player: any) => player.id),
            players: fallbackPlayers,
            playerProfiles: fallbackPlayers,
          };
          setX01Config(effectiveConfig);
        }

        if (!effectiveConfig && !isResume) {
          page = (
            <div className="container" style={{ padding: 16 }}>
              <button onClick={() => go("x01setup")}>← Retour</button>
              <p>Configuration X01 manquante.</p>
            </div>
          );
          break;
        }

        const rawStart = Number(effectiveConfig?.start ?? effectiveConfig?.startScore ?? getX01DefaultStart(store));
        const startClamped: 301 | 501 | 701 | 901 =
          rawStart === 301 || rawStart === 501 || rawStart === 701 || rawStart === 901 ? (rawStart as any) : 501;

        const rawProfileSources = [
          ...(Array.isArray(effectiveConfig?.players) ? effectiveConfig.players : []),
          ...(Array.isArray(effectiveConfig?.playerProfiles) ? effectiveConfig.playerProfiles : []),
          ...routePlayers,
          ...safeStoreProfiles,
        ];
        const profilesById = new Map<string, any>();
        rawProfileSources.forEach((profile: any) => {
          const normalized = normalizePlayProfile(profile);
          if (normalized && !profilesById.has(normalized.id)) profilesById.set(normalized.id, normalized);
        });

        const playerIdsFromConfig = Array.isArray(effectiveConfig?.playerIds)
          ? effectiveConfig.playerIds.map((id: any) => String(id || "").trim()).filter(Boolean)
          : [];
        const playerIdsFromPlayers = Array.isArray(effectiveConfig?.players)
          ? effectiveConfig.players.map((player: any) => String(player?.id || player?.userId || player?.profileId || "").trim()).filter(Boolean)
          : [];
        const playerIds = playerIdsFromConfig.length ? playerIdsFromConfig : playerIdsFromPlayers;
        const playPlayers = (playerIds.length ? playerIds : Array.from(profilesById.keys()))
          .map((id: string) => profilesById.get(id) || normalizePlayProfile({ id, name: "Joueur" }))
          .filter(Boolean);

        if (!isResume && playPlayers.length === 0) {
          page = (
            <div className="container" style={{ padding: 16 }}>
              <button onClick={() => go(isOnline ? "online" : "x01setup")}>← Retour</button>
              <p>Aucun joueur X01 valide pour démarrer la partie.</p>
            </div>
          );
          break;
        }

        const outMode = normalizeX01PlayMode(
          effectiveConfig?.outMode ?? (effectiveConfig?.doubleOut ? "double" : "single"),
          effectiveConfig?.doubleOut ? "double" : "single"
        );
        const inMode = normalizeX01PlayMode(
          effectiveConfig?.inMode ?? (effectiveConfig?.doubleIn ? "double" : "single"),
          effectiveConfig?.doubleIn ? "double" : "single"
        );

        const x01PlayConfig = {
          ...(effectiveConfig || {}),
          startScore: startClamped,
          start: startClamped,
          inMode,
          outMode,
          gameMode: playPlayers.length <= 1 ? "solo" : "multi",
          players: playPlayers,
          teams: undefined,
          legsPerSet: effectiveConfig?.legsPerSet || 1,
          setsToWin: effectiveConfig?.setsToWin || 1,
          serveMode: effectiveConfig?.randomOrder ? "random" : "alternate",
        };

        const freshToken = routeParams?.fresh ?? Date.now();
        const key = isResume ? `resume-${routeParams.resumeId}` : `fresh-${freshToken}`;

        page = (
          <X01Play
            key={key}
            config={x01PlayConfig as any}
            onFinish={(m) => pushHistory(enrichOnlineMatchForHistory(m, "x01", routeParams))}
            onExit={() => (isOnline ? go("online") : go("x01setup"))}
          />
        );
        break;
      }

      case "challenge_config":
        page = <ChallengeConfig go={go} params={routeParams} profiles={store.profiles} activeProfileId={store.activeProfileId ?? null} />;
        break;
      case "challenge_play":
        page = <ChallengePlay go={go} params={routeParams} />;
        break;
      case "challenge_leaderboard":
        page = <ChallengeLeaderboardPage go={go} params={routeParams} />;
        break;

      case "x01_config_v3": {
        const launchMode = routeParams?.awenaVoiceSetup ? "arcade" : String(routeParams?.launchMode || "");
        if (launchMode === "quick") {
          page = (
            <X01QuickConfig
              onBack={() => go("x01_config_v3")}
              onStart={(cfg) => {
                choiceStartOrderCurrentConfig.current = cfg;
                setX01ConfigV3(cfg);
                go("x01_play_v3", { fresh: Date.now(), quickParty: true });
              }}
            />
          );
        } else if (launchMode === "arcade") {
          page = (
            <X01ConfigV3
              profiles={store.profiles}
              activeProfileId={store.activeProfileId ?? null}
              onStartOrderModeChange={setChoiceStartOrderMode}
              onBack={() => go("x01_config_v3")}
              onStart={(cfg) => {
                choiceStartOrderCurrentConfig.current = { ...(cfg as any), quickParty: false, partyMode: "arcade", profileStatsDeferred: false };
                setX01ConfigV3(choiceStartOrderCurrentConfig.current as any);
                go("x01_play_v3", { fresh: Date.now(), quickParty: false });
              }}
              go={go}
              voiceSetupRequested={!!routeParams?.awenaVoiceSetup}
              voiceSetupRequestId={routeParams?.awenaVoiceRequestId ?? null}
            />
          );
        } else {
          page = (
            <GameModeEntryChoice
              title="X01"
              gameId="x01"
              onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }}
              subtitle="PARTIE RAPIDE OU EXPÉRIENCE ARCADE"
              onBack={() => go("games")}
              onQuick={() => go("x01_config_v3", { launchMode: "quick" })}
              onArcade={() => go("x01_config_v3", { launchMode: "arcade" })}
            />
          );
        }
        break;
      }

      case "x01_play_v3": {
        page = (
          <X01PlayV3Route
            x01ConfigV3={x01ConfigV3}
            setX01ConfigV3={setX01ConfigV3}
            go={go}
            routeParams={routeParams}
          />
        );
        break;
      }
      case "camera_scoring_setup":
        page = <CameraScoringSetup go={go} params={routeParams} />;
        break;

      case "camera_scoring_calibration":
        page = <CameraScoringCalibration go={go} params={routeParams} />;
        break;

      case "x01_device_camera":
        page = <X01DeviceCameraPage go={go} params={routeParams} />;
        break;

      case "closest_center_device_camera":
        page = <ClosestCenterDeviceCameraPage go={go} params={routeParams} />;
        break;

      case "x01_end":
        page = <X01End store={store} go={go} params={routeParams} />;
        break;

      case "cricket": {
        const cricketLaunchMode = String(routeParams?.launchMode || (routeParams?.quickParty ? "quick_play" : (routeParams?.resume || routeParams?.rec || routeParams?.snapshot ? "arcade" : "")));
        if (cricketLaunchMode === "quick") {
          page = <QuickPartyModeConfig modeId="cricket" title={DARTS_GAMES.find(g => g.tab === "cricket" && String(g.variantId || "") === String(routeParams?.variantId || ""))?.label?.toUpperCase() || (String(routeParams?.variantId || "").toLowerCase() === "extended" ? "TACTICS" : "CRICKET")} params={{ ...routeParams, quickExtended: String(routeParams?.variantId || "").toLowerCase() === "extended" }} onBack={() => go("cricket")} onStart={(result) => go(result.route, result.params)} />;
        } else if (cricketLaunchMode === "arcade" || cricketLaunchMode === "quick_play") {
          page = (
            <CricketPlay
              go={go}
              profiles={cricketLaunchMode === "quick_play" ? (routeParams?.quickPlayers ?? []) : (store.profiles ?? [])}
              params={routeParams}
              onFinish={(m: any) => pushHistory(enrichOnlineMatchForHistory(m, "cricket", routeParams))}
            />
          );
        } else {
          const requestedCricketGame = DARTS_GAMES.find((g) => g.tab === "cricket" && g.variantId && String(g.variantId) === String(routeParams?.variantId || ""));
          const cricketChoiceId = requestedCricketGame?.id || "cricket";
          page = <GameModeEntryChoice title={requestedCricketGame?.label?.toUpperCase() || "CRICKET"} tickerId={cricketChoiceId} gameId={cricketChoiceId} onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} subtitle="PARTIE RAPIDE OU EXPÉRIENCE ARCADE" onBack={() => go("games")} onQuick={() => go("cricket", { ...routeParams, launchMode: "quick" })} onArcade={() => go("cricket", { ...routeParams, launchMode: "arcade" })} />;
        }
        break;
      }

      case "killer":
      case "killer_config": {
        const killerLaunchMode = String(routeParams?.launchMode || (routeParams?.quickParty ? "quick" : (routeParams?.config || routeParams?.resume || routeParams?.rec ? "arcade" : "")));
        const killerTitle = String(routeParams?.variantId || routeParams?.gameId || "").toLowerCase().includes("progressive") ? "KILLER PROGRESSIF" : "KILLER";
        if (killerLaunchMode === "quick") {
          page = <QuickPartyModeConfig modeId="killer" title={killerTitle} params={routeParams} onBack={() => go("killer_config", { ...routeParams, launchMode: undefined })} onStart={(result) => go(result.route, result.params)} />;
        } else if (killerLaunchMode === "arcade") {
          page = <KillerConfig key={`killer-config-${String(routeParams?.variantId || routeParams?.gameId || "classic")}`} store={store} update={update} go={go} params={routeParams} onBack={() => go("killer_config", { ...routeParams, launchMode: undefined })} />;
        } else {
          page = <GameModeEntryChoice title={killerTitle} gameId={killerTitle.includes("PROGRESSIF") ? "killer_progressive" : "killer"} onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} subtitle="PARTIE RAPIDE OU EXPÉRIENCE ARCADE" onBack={() => go("games")} onQuick={() => go("killer_config", { ...routeParams, launchMode: "quick" })} onArcade={() => go("killer_config", { ...routeParams, launchMode: "arcade" })} />;
        }
        break;
      }

      case "killer_play": {
        page = <KillerPlayRoute store={store} go={go} routeParams={routeParams} onFinish={(m: any) => pushHistory(enrichOnlineMatchForHistory(m, "killer", routeParams))} />;
        break;
      }

      case "killer_summary":
        page = <KillerSummaryPage store={store} go={go} params={routeParams} />;
        break;

      case "five_lives_config": {
        const isChase = String(routeParams?.variantId || routeParams?.gameId || "").toLowerCase() === "chase";
        const launchMode = String(routeParams?.launchMode || (routeParams?.quickParty ? "quick" : (routeParams?.config || routeParams?.resume || routeParams?.rec ? "arcade" : "")));
        // CHASE est un preset du moteur Five Lives, pas une deuxième implémentation.
        // Ouvre sa configuration dédiée directement, avec égalité acceptée.
        if (isChase && !launchMode) page = <GameModeEntryChoice title="CHASE" tickerId="chase" gameId="chase" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} onBack={() => go("games")} onQuick={() => go("five_lives_config", { ...routeParams, variantId: "chase", launchMode: "quick" })} onArcade={() => go("five_lives_config", { ...routeParams, variantId: "chase", launchMode: "arcade" })} />;
        else if (isChase && launchMode === "quick") page = <QuickPartyModeConfig modeId="five_lives" title="CHASE" params={routeParams} onBack={() => go("five_lives_config", { variantId: "chase" })} onStart={(result) => go(result.route, result.params)} />;
        else if (isChase) page = <FiveLivesConfig key="five-lives-chase" store={store} go={go} presetVariantId="chase" onBack={() => go("games", { gamesView: "all", gamesCategory: "variant" })} />;
        else if (launchMode === "quick") page = <QuickPartyModeConfig modeId="five_lives" title="5 VIES" params={routeParams} onBack={() => go("five_lives_config")} onStart={(result) => go(result.route, result.params)} />;
        else if (launchMode === "arcade") page = <FiveLivesConfig key="five-lives-main" store={store} go={go} onBack={() => go("five_lives_config")} />;
        else page = <GameModeEntryChoice title="5 VIES" gameId="five_lives" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} subtitle="PARTIE RAPIDE OU EXPÉRIENCE ARCADE" family="five_lives" onVariant={() => go("five_lives_config", { variantId: "chase", launchMode: "arcade" })} onBack={() => go("games")} onQuick={() => go("five_lives_config", { launchMode: "quick" })} onArcade={() => go("five_lives_config", { launchMode: "arcade" })} />;
        break;
      }

      case "five_lives_play": {
        const cfg = routeParams?.config;
        if (!cfg) {
          page = (
            <div style={{ padding: 16 }}>
              <button onClick={() => go("five_lives_config")}>← Retour</button>
              <p>Configuration « Les 5 vies » manquante.</p>
            </div>
          );
          break;
        }
        page = <FiveLivesPlay key={String(cfg?.id || "five-lives")} store={store} go={go} config={cfg} resumeDraft={routeParams?.resumeDraft === true} onFinish={(m: any, options?: { navigate?: boolean; confirmPersistence?: boolean; suppressFailureAlert?: boolean }) => pushHistory(enrichOnlineMatchForHistory(m, "five_lives", routeParams), options)} />;
        break;
      }

      case "gros_6_config":
        page = routeParams?.launchMode === "quick" ? <QuickIndependentDartsConfig modeId="gros_6" go={go} onBack={() => go("games")} /> : <Gros6Config store={store} go={go} />;
        break;

      case "gros_6_play": {
        const cfg = routeParams?.config || routeParams?.rec?.resume?.config || routeParams?.rec?.payload?.config || routeParams?.rec?.decoded?.config;
        const initialSnapshot = routeParams?.snapshot || routeParams?.initialSnapshot || routeParams?.rec?.resume?.state || routeParams?.rec?.payload?.state || routeParams?.rec?.payload?.snapshot || routeParams?.rec?.decoded?.state || null;
        if (!cfg) {
          page = (
            <div style={{ padding: 16 }}>
              <button onClick={() => go("gros_6_config")}>← Retour</button>
              <p>Configuration « Gros 6 » manquante.</p>
            </div>
          );
          break;
        }
        page = <Gros6Play store={store} go={go} config={cfg} initialSnapshot={initialSnapshot} onFinish={(m: any) => pushHistory(enrichOnlineMatchForHistory(m, "gros_6", routeParams))} />;
        break;
      }

      case "shanghai": {
        const launchMode = String(routeParams?.launchMode || (routeParams?.quickParty ? "quick" : (routeParams?.config || routeParams?.resume || routeParams?.rec ? "arcade" : "")));
        if (launchMode === "quick") page = <QuickPartyModeConfig modeId="shanghai" title="SHANGHAI" params={routeParams} onBack={() => go("shanghai")} onStart={(result) => go(result.route, result.params)} />;
        else if (launchMode === "arcade") page = <ShanghaiConfigPage store={store} go={go} onBack={() => go("shanghai")} />;
        else page = <GameModeEntryChoice title="SHANGHAI" tickerId="shanghai" gameId="shanghai" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} subtitle="PARTIE RAPIDE OU EXPÉRIENCE ARCADE" onBack={() => go("games")} onQuick={() => go("shanghai", { launchMode: "quick" })} onArcade={() => go("shanghai", { launchMode: "arcade" })} />;
        break;
      }

      case "shanghai_play": {
        const cfg = routeParams?.config;
        if (!cfg) {
          page = (
            <div style={{ padding: 16 }}>
              <button onClick={() => go("shanghai")}>← Retour</button>
              <p>Configuration SHANGHAI manquante.</p>
            </div>
          );
          break;
        }
        page = <ShanghaiPlay config={cfg} params={routeParams} onFinish={(m: any) => pushHistory(enrichOnlineMatchForHistory(m, "shanghai", routeParams))} />;
        break;
      }

      case "shanghai_end":
        page = <ShanghaiEnd params={{ ...routeParams, go }} />;
        break;

      case "darts_mode_summary": {
        const mode = String(routeParams?.rec?.kind || routeParams?.mode || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        if (mode==="jdc") page = <JdcSummary go={go} params={routeParams} />;
        else if (["game170","v170","170","happymille"].includes(mode)) page = <ScoreRaceSummary mode={mode==="happymille"?"happy_mille":"game_170"} go={go} params={routeParams} />;
        else page = <DartsModeSummaryPage store={store} go={go} params={routeParams} />;
        break;
      }

      // ✅ NEW: WARFARE
      case "warfare_config":
        page = routeParams?.launchMode === "quick" ? <QuickIndependentDartsConfig modeId="warfare" go={go} onBack={() => go("games")} /> : <WarfareConfigPage store={store} go={go} />;
        break;

      case "warfare_play": {
        const cfg = routeParams?.config;
        if (!cfg) {
          page = (
            <div style={{ padding: 16 }}>
              <button onClick={() => go("warfare_config")}>← Retour</button>
              <p>Configuration WARFARE manquante.</p>
            </div>
          );
          break;
        }
        page = <WarfarePlay go={go} config={cfg} onFinish={(m: any) => pushHistory(enrichOnlineMatchForHistory(m, "warfare", routeParams))} />;
        break;
      }

      // ✅ NEW: BATTLE ROYALE (CONFIG)
      case "battle_royale": {
        const launchMode = String(routeParams?.launchMode || "");
        if (launchMode === "quick") page = <QuickBattleRoyaleConfig go={go} onBack={() => go("battle_royale")} />;
        else if (launchMode === "arcade") page = <BattleRoyaleConfigPage store={store} go={go} />;
        else page = <GameModeEntryChoice title="BATTLE ROYALE" tickerId="battle_royale" gameId="battle_royale" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} onBack={() => go("games")} onQuick={() => go("battle_royale", { launchMode: "quick" })} onArcade={() => go("battle_royale", { launchMode: "arcade" })} />;
        break;
      }

      case "battle_royale_play": {
        const cfg = routeParams?.config;
        if (!cfg) { page = <div>Config manquante</div>; break; }
        page = <BattleRoyalePlay store={store} go={go} config={cfg} onFinish={(m) => pushHistory(enrichOnlineMatchForHistory(m, "battle_royale", routeParams))} />;
        break;
      }

      case "kids":
        page = <KidsPage key={String(routeParams?.origin || "training")} go={go} origin={routeParams?.origin === "games" || routeParams?.origin === "profiles" ? routeParams.origin : "training"} />;
        break;

      case "training":
        if (isPrecisionSport(activeSport)) {
          page = <PrecisionSportPage sport={activeSport} section="training" store={store} go={go} />;
          break;
        }
        page = <TrainingMenu go={go} section={routeParams?.section === "free" ? "free" : undefined} />;
        break;

      case "training_x01":
        // ✅ NEW: menu de config avant de lancer Training X01
        page = <TrainingX01Config store={store} go={go} />;
        break;

      case "training_x01_play": {
        // config optionnelle (si absente, on garde le comportement legacy)
        page = <TrainingX01Play go={go} params={routeParams} />;
        break;
      }

      case "training_stats":
        page = <RedirectToStatsTraining go={go} />;
        break;

      case "training_clock":
        page = (
          <TrainingClock
            profiles={store.profiles ?? []}
            activeProfileId={store.activeProfileId ?? null}
            go={go}
            onFinish={(m: any) => pushHistory(m, { navigate: false })}
          />
        );
        break;

      case "training_mode": {
        const modeId: string | undefined = routeParams?.modeId || routeParams?.gameId;
        if (!modeId) {
          page = <div style={{ padding: 16 }}>Mode Training manquant</div>;
          break;
        }
        page = <TrainingModePage key={`${modeId}-${routeParams?.initialChallengeId || ""}`} modeId={modeId} initialAcademyPerfect={Boolean(routeParams?.academyPerfect)} onOpenPerfect={(profileId,dartSetId,targets) => go("training_perfect_segments", {profileId,dartSetId,variant:"coach",coachTargets:targets,returnTo:"academy"})} onOpenPerfectStats={(profileId) => go("perfect_segments",{profileId,returnTo:"academy"})} x01PerformancePlan={routeParams?.x01PerformancePlan} initialChallengeId={routeParams?.initialChallengeId} profiles={store.profiles ?? []} initialChallengeCatalog={Boolean(routeParams?.challengeCatalog)} onOpenChallenge={(config, presetId, snapshot) => go("challenge_play", { config, snapshot, fromTrainingLab: true, trainingChallengePresetId: presetId })} onCustomizeChallenge={(presetId, participantId) => presetId === "spider-solo" ? go("spider_config", {spiderChallenge:true,challengeReturn:"lab",participantId}) : go("challenge_config", { fromTrainingLab: true, trainingChallengePresetId: presetId, trainingParticipantId: participantId })} onExit={() => routeParams?.returnToChallenge ? go("challenge_config", { challengeReturn: routeParams.challengeReturn }) : go("training", routeParams?.trainingSection === "free" ? { section: "free" } : undefined)} />;
        break;
      }

      case "avatar": {
        const botId: string | undefined = routeParams?.botId;
        const profileIdFromParams: string | undefined = routeParams?.profileId;
        const backTo: Tab = (routeParams?.from as Tab) || "profiles";
        const isBotMode = !!routeParams?.isBot;

        // =========================
        // BOT AVATAR (LOCAL ONLY)
        // =========================
        if (botId) {
          const bots = loadBotsLS();
          const targetBot = bots.find((b) => b.id === botId) ?? null;

          async function handleSaveAvatarBot({ pngDataUrl, name }: { pngDataUrl: string; name: string }) {
            const latestBots = loadBotsLS();
            const latestTarget = latestBots.find((b) => b.id === botId) ?? targetBot ?? null;
            if (!latestTarget) return go(backTo);

            const safeAvatarDataUrl = await enforceSafeAvatarDataUrl(pngDataUrl).catch(() => null);
            const finalAvatarDataUrl = safeAvatarDataUrl || (typeof pngDataUrl === "string" && pngDataUrl.startsWith("data:image/") ? pngDataUrl : null);
            const nowIso = new Date().toISOString();

            let uploadRes: any = null;
            try {
              if ((online as any)?.status === "signed_in" && finalAvatarDataUrl) {
                uploadRes = await onlineApi.uploadMediaAsset({
                  dataUrl: finalAvatarDataUrl,
                  ownerId: latestTarget.id,
                  kind: "bot_avatar",
                  variant: "full",
                } as any);
              }
            } catch (e) {
              console.warn("[AvatarUpload] bot upload failed -> local cache only", e);
            }

            const next = latestBots.slice();
            const idx = next.findIndex((b) => b.id === latestTarget.id);

            const updated: BotLS = {
              ...latestTarget,
              name: name?.trim() || latestTarget.name,
              avatarDataUrl: finalAvatarDataUrl ?? latestTarget.avatarDataUrl ?? null,
              avatar: uploadRes?.publicUrl || latestTarget.avatar || null,
              avatarUrl: uploadRes?.publicUrl || latestTarget.avatarUrl || null,
              avatarAssetId: uploadRes?.avatarAssetId || uploadRes?.assetId || latestTarget.avatarAssetId || null,
              avatarThumbAssetId: uploadRes?.avatarThumbAssetId || latestTarget.avatarThumbAssetId || null,
              avatarFullAssetId: uploadRes?.avatarFullAssetId || uploadRes?.avatarAssetId || uploadRes?.assetId || latestTarget.avatarFullAssetId || null,
              avatarCastAssetId: uploadRes?.avatarCastAssetId || latestTarget.avatarCastAssetId || null,
              avatarUpdatedAt: uploadRes?.avatarUpdatedAt || nowIso,
              updatedAt: nowIso,
            };

            if (idx >= 0) next[idx] = updated;
            else next.push(updated);

            const saved = saveBotsLS(next);
            if (!saved) {
              alert("Enregistrement avatar BOT impossible (stockage plein ?)");
              return;
            }
            if (finalAvatarDataUrl) {
              void captureUserMediaFallback(botAvatarMediaKey(latestTarget.id), finalAvatarDataUrl, {
                kind: "bot_avatar",
                updatedAt: Date.now(),
              }).catch((error) => console.warn("[AvatarUpload] bot R2 mirror failed", error));
            }
            try { window.dispatchEvent(new Event("dc:bots-changed")); } catch {}
            try {
              const w: any = window as any;
              if (typeof w?.__markNasSyncDirty === "function") w.__markNasSyncDirty("bots_avatar_save");
            } catch {}
            go(backTo);
          }

          page = (
            <div style={{ padding: 0 }}>
              <AvatarCreator size={512} defaultName={targetBot?.name || ""} onSave={handleSaveAvatarBot} onBack={() => go(backTo)} isBotMode={true} />
            </div>
          );
          break;
        }

        // =========================
        // PROFILE AVATAR (SUPABASE)
        // =========================
        const targetProfile = store.profiles.find((p) => p.id === (profileIdFromParams || store.activeProfileId)) ?? null;

        async function handleSaveAvatarProfile({ pngDataUrl, name }: { pngDataUrl: string; name: string }) {
          if (!targetProfile) return;

          const trimmedName = (name || "").trim();
          const now = Date.now();
          const safeAvatarDataUrl = await enforceSafeAvatarDataUrl(pngDataUrl).catch(() => null);
          const finalAvatarDataUrl = safeAvatarDataUrl || (typeof pngDataUrl === "string" && pngDataUrl.startsWith("data:image/") ? pngDataUrl : null);

          try {
            let uploadRes: any = null;
            const currentOnlineUserId = String((online as any)?.user?.id || "");
            const targetId = String(targetProfile?.id || "");
            const targetUserId = String((targetProfile as any)?.userId || "");
            const looksOnlineMirror = !!((targetProfile as any)?.isOnlineMirror || (targetProfile as any)?.source === "online" || targetId.startsWith("online:"));
            const isMainAccountProfile = !!currentOnlineUserId && (targetId === currentOnlineUserId || targetUserId === currentOnlineUserId || looksOnlineMirror);
            if ((online as any)?.status === "signed_in" && finalAvatarDataUrl) {
              if (isMainAccountProfile) {
                uploadRes = await onlineApi.uploadAvatarImage({
                  dataUrl: finalAvatarDataUrl,
                  updateProfile: true,
                } as any);
              } else {
                uploadRes = await onlineApi.uploadMediaAsset({
                  dataUrl: finalAvatarDataUrl,
                  kind: "local_profile_avatar",
                  ownerId: targetId,
                  variant: "full",
                } as any);
              }
            }

            try {
              setAvatarCache({
                profileId: String(targetProfile.id),
                avatarDataUrl: finalAvatarDataUrl || null,
                avatarUrl: uploadRes?.publicUrl || null,
                avatarUpdatedAt: now,
                avatarAssetId: uploadRes?.avatarAssetId || uploadRes?.assetId || null,
                avatarThumbAssetId: uploadRes?.avatarThumbAssetId || null,
                avatarFullAssetId: uploadRes?.avatarFullAssetId || null,
                avatarCastAssetId: uploadRes?.avatarCastAssetId || null,
              } as any);
            } catch {}

            // R2 AVATAR FAILOVER : réplique aussi une miniature directement dans
            // Cloudflare R2. Aucun passage par le NAS/PostgreSQL : même si le
            // QNAP tombe ensuite, ProfileAvatar pourra la relire via Pages/R2.
            if (finalAvatarDataUrl) {
              // Deux miroirs complémentaires :
              // 1) miniature historique pour compatibilité,
              // 2) copie EXACTE dans le coffre média R2 v2.
              void mirrorAvatarFallbackToR2(String(targetProfile.id), finalAvatarDataUrl, {
                avatarUpdatedAt: uploadRes?.avatarUpdatedAt || now,
                avatarAssetId: uploadRes?.avatarAssetId || uploadRes?.assetId || null,
              }).catch((r2Error) => {
                console.warn("[AvatarUpload] R2 avatar mirror skipped", r2Error);
              });
              void captureUserMediaFallback(profileAvatarMediaKey(targetProfile.id), finalAvatarDataUrl, {
                kind: isMainAccountProfile ? "profile_avatar" : "local_profile_avatar",
                updatedAt: now,
              }).catch((r2Error) => {
                console.warn("[AvatarUpload] exact R2 avatar mirror failed", r2Error);
              });
            }

            setProfiles((list) =>
              list.map((p) =>
                p.id === targetProfile.id
                  ? {
                      ...p,
                      name: trimmedName || p.name,
                      avatarUrl: uploadRes?.publicUrl || p.avatarUrl,
                      avatarPath: uploadRes?.path || p.avatarPath,
                      avatarUpdatedAt: uploadRes?.avatarUpdatedAt || now,
                      avatarAssetId: uploadRes?.avatarAssetId || uploadRes?.assetId || p.avatarAssetId,
                      avatarThumbAssetId: uploadRes?.avatarThumbAssetId || p.avatarThumbAssetId,
                      avatarFullAssetId: uploadRes?.avatarFullAssetId || p.avatarFullAssetId,
                      avatarCastAssetId: uploadRes?.avatarCastAssetId || p.avatarCastAssetId,
                      avatarDataUrl: finalAvatarDataUrl || p.avatarDataUrl,
                      avatar: uploadRes?.publicUrl || p.avatar,
                    }
                  : p
              )
            );

            if ((online as any)?.status === "signed_in") {
              try {
                const currentOnlineUserId = String((online as any)?.user?.id || "");
                const targetId = String(targetProfile?.id || "");
                const targetUserId = String((targetProfile as any)?.userId || "");
                const looksOnlineMirror = !!((targetProfile as any)?.isOnlineMirror || (targetProfile as any)?.source === "online" || targetId.startsWith("online:"));
                const isMainAccountProfile = !!currentOnlineUserId && (targetId === currentOnlineUserId || targetUserId === currentOnlineUserId || looksOnlineMirror);
                if (isMainAccountProfile) {
                  await onlineApi.updateProfile({
                    displayName: trimmedName || targetProfile.name || undefined,
                    avatarUrl: uploadRes?.publicUrl || undefined,
                    avatarAssetId: uploadRes?.avatarAssetId || uploadRes?.assetId || undefined,
                    avatarThumbAssetId: uploadRes?.avatarThumbAssetId || undefined,
                    avatarFullAssetId: uploadRes?.avatarFullAssetId || undefined,
                    avatarCastAssetId: uploadRes?.avatarCastAssetId || undefined,
                  } as any);
                  try { await (online as any)?.refresh?.(); } catch {}
                }
              } catch (e) {
                console.warn("[AvatarUpload] online updateProfile failed", e);
              }
            }

            go(backTo);
          } catch (e) {
            console.error("[AvatarUpload] upload failed -> fallback local avatarDataUrl", e);
            setProfiles((list) =>
              list.map((p) => (p.id === targetProfile.id ? { ...p, name: trimmedName || p.name, avatarDataUrl: finalAvatarDataUrl || pngDataUrl } : p))
            );
            const r2Source = finalAvatarDataUrl || (typeof pngDataUrl === "string" ? pngDataUrl : "");
            if (r2Source) {
              void mirrorAvatarFallbackToR2(String(targetProfile.id), r2Source, { avatarUpdatedAt: now })
                .catch((r2Error) => console.warn("[AvatarUpload] local-only R2 mirror skipped", r2Error));
              void captureUserMediaFallback(profileAvatarMediaKey(targetProfile.id), r2Source, {
                kind: "local_profile_avatar",
                updatedAt: now,
              }).catch((r2Error) => console.warn("[AvatarUpload] local-only exact R2 mirror failed", r2Error));
            }
            go(backTo);
          }
        }

        page = (
          <div style={{ padding: 0 }}>
            <AvatarCreator size={512} defaultName={targetProfile?.name || ""} onSave={handleSaveAvatarProfile} onBack={() => go(backTo)} isBotMode={isBotMode} />
          </div>
        );
        break;
      }



      // ============================================================
      // ✅ NEW: Dedicated Darts modes (Config + Play)
      // - Chaque page reçoit setTab=go + params=routeParams
      // - Les Config poussent vers "<mode>_play" avec { config }
      // ============================================================
      case "halve_it_config": {
        const isSplitScore = String(routeParams?.variantId || routeParams?.gameId || "").toLowerCase() === "split_score";
        // SPLIT SCORE réutilise le moteur HALVE-IT avec un preset canonique.
        // Entrée directe : aucun passage dans une configuration Halve-It classique.
        if (isSplitScore) {
          if (!routeParams?.launchMode) page = <GameModeEntryChoice title="SPLIT SCORE" tickerId="split_score" gameId="split_score" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} onBack={() => go("games")} onQuick={() => go("halve_it_config", { ...routeParams, variantId: "split_score", launchMode: "quick" })} onArcade={() => go("halve_it_config", { ...routeParams, variantId: "split_score", launchMode: "arcade" })} />;
          else if (routeParams?.launchMode === "quick") page = <QuickPartyModeConfig modeId="halve_it" title="SPLIT SCORE" params={routeParams} onBack={() => go("halve_it_config", { variantId: "split_score" })} onStart={(result) => go(result.route, result.params)} />;
          else page = <HalveItConfig key="halve-it-split-score" store={store} go={go} setTab={go} params={{ ...routeParams, variantId: "split_score", launchMode: "arcade" }} onBack={() => go("games", { gamesView: "all", gamesCategory: "variant" })} />;
          break;
        }
        const launchMode = String(routeParams?.launchMode || (routeParams?.quickParty ? "quick" : (routeParams?.config || routeParams?.resume || routeParams?.rec || routeParams?.mode === "halve_it" ? "arcade" : "")));
        if (launchMode === "quick") page = <QuickPartyModeConfig modeId="halve_it" title="HALVE-IT" params={routeParams} onBack={() => go("halve_it_config")} onStart={(result) => go(result.route, result.params)} />;
        else if (launchMode === "arcade") page = <HalveItConfig key="halve-it-main" store={store} go={go} setTab={go} params={routeParams} onBack={() => go("halve_it_config")} />;
        else page = <GameModeEntryChoice title="HALVE-IT" gameId="halve_it" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} subtitle="PARTIE RAPIDE OU EXPÉRIENCE ARCADE" family="halve_it" onVariant={() => go("halve_it_config", { variantId: "split_score", launchMode: "arcade" })} onBack={() => go("games")} onQuick={() => go("halve_it_config", { launchMode: "quick" })} onArcade={() => go("halve_it_config", { launchMode: "arcade" })} />;
        break;
      }
      case "halve_it_play":
        page = (
          <HalveItPlay
            key={String(routeParams?.sessionId || (routeParams?.variantId === "split_score" ? "split-score" : "halve-it"))}
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean; confirmPersistence?: boolean; suppressFailureAlert?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, routeParams?.variantId === "split_score" ? "split_score" : "halve_it", routeParams), options)
            }
          />
        );
        break;

      case "count_up_config": {
        const launchMode = String(routeParams?.launchMode || "");
        if (launchMode === "quick") page = <QuickSimpleRoundsConfig modeId="count_up" onBack={() => go("count_up_config")} onStart={(params) => go("count_up_play", params)} />;
        else if (launchMode === "arcade" || routeParams?.resume || routeParams?.config) page = <DefiConfig setTab={go} params={{ ...routeParams, modeId: "count_up" }} />;
        else page = <GameModeEntryChoice title="COUNT UP" tickerId="count_up" gameId="count_up" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} onBack={() => go("games")} onQuick={() => go("count_up_config", { ...routeParams, launchMode: "quick" })} onArcade={() => go("count_up_config", { ...routeParams, launchMode: "arcade" })} />;
        break;
      }
      case "count_up_play":
        page = <DefiPlay setTab={go} params={{ ...routeParams, modeId: "count_up" }} />;
        break;

      case "prisoner_config":
        page = routeParams?.launchMode === "quick" ? <QuickIndependentDartsConfig modeId="prisoner" go={go} onBack={() => go("games")} /> : <PrisonerConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "prisoner_play":
        page = (
          <PrisonerPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "prisoner", routeParams), options)
            }
          />
        );
        break;

      case "super_bull_config": {
        const superBullConfigMode = String(routeParams?.config?.partyMode || routeParams?.config?.entryMode || "").toLowerCase();
        const launchMode = String(
          routeParams?.launchMode ||
          (routeParams?.quickParty === true || routeParams?.config?.quickParty === true || superBullConfigMode === "quick"
            ? "quick"
            : (routeParams?.config || routeParams?.resume || routeParams?.rec || routeParams?.mode === "super_bull" ? "arcade" : ""))
        );
        if (launchMode === "quick") {
          page = <SuperBullConfig store={store} go={go} setTab={go} params={{ ...routeParams, launchMode: "quick" }} />;
        } else if (launchMode === "arcade") {
          page = <SuperBullConfig store={store} go={go} setTab={go} params={{ ...routeParams, launchMode: "arcade" }} />;
        } else {
          page = <GameModeEntryChoice title="SUPER BULL" gameId="super_bull" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} subtitle="PARTIE RAPIDE OU EXPÉRIENCE ARCADE" onBack={() => go("games")} onQuick={() => go("super_bull_config", { launchMode: "quick" })} onArcade={() => go("super_bull_config", { launchMode: "arcade" })} />;
        }
        break;
      }
      case "super_bull_play":
        page = <SuperBullPlay setTab={go} params={routeParams} />;
        break;

      case "shooter_config": {
        const launchMode = String(routeParams?.launchMode || (routeParams?.quickParty ? "quick" : (routeParams?.config || routeParams?.resume || routeParams?.rec || routeParams?.mode === "shooter" ? "arcade" : "")));
        if (launchMode === "quick") page = <QuickPartyModeConfig modeId="shooter" title="SHOOTER" params={routeParams} onBack={() => go("shooter_config")} onStart={(result) => go(result.route, result.params)} />;
        else if (launchMode === "arcade") page = <ShooterConfig store={store} go={go} setTab={go} params={routeParams} onBack={() => go("shooter_config")} />;
        else page = <GameModeEntryChoice title="SHOOTER" gameId="shooter" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} subtitle="PARTIE RAPIDE OU EXPÉRIENCE ARCADE" onBack={() => go("games")} onQuick={() => go("shooter_config", { launchMode: "quick" })} onArcade={() => go("shooter_config", { launchMode: "arcade" })} />;
        break;
      }
      case "shooter_play":
        page = (
          <ShooterPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "shooter", routeParams), options)
            }
          />
        );
        break;

      case "darts_racer_config":
        page = <DartsRacerConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "darts_racer_play":
        page = (
          <DartsRacerPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "darts_racer", routeParams), options)
            }
          />
        );
        break;

      case "top_10_config":
        page = <Top10Config store={store} setTab={go} params={routeParams} />;
        break;
      case "top_10_play":
        page = <Top10Play setTab={go} params={routeParams} />;
        break;
      case "tic_tac_toe_config":
        page = <TicTacToeConfig store={store} setTab={go} params={routeParams} />;
        break;
      case "tic_tac_toe_play":
        page = <TicTacToePlay setTab={go} params={routeParams} />;
        break;

      case "knockout_config": {
        const launchMode = String(routeParams?.launchMode || "");
        if (launchMode === "quick") page = <QuickKnockoutConfig onBack={() => go("knockout_config")} onStart={(params: any) => go("knockout_play", params)} />;
        else if (launchMode === "arcade" || routeParams?.resume || routeParams?.config) page = <KnockoutConfig setTab={go} params={routeParams} />;
        else page = <GameModeEntryChoice title="KNOCKOUT" tickerId="knockout" gameId="knockout" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} onBack={() => go("games")} onQuick={() => go("knockout_config", { ...routeParams, launchMode: "quick" })} onArcade={() => go("knockout_config", { ...routeParams, launchMode: "arcade" })} />;
        break;
      }
      case "knockout_play":
        page = <KnockoutPlay setTab={go} params={routeParams} />;
        break;

      case "bobs_27_config": {
        const launchMode = routeParams?.launchMode === "quick" ? "quick" : routeParams?.launchMode === "arcade" || routeParams?.resume || routeParams?.config ? "arcade" : null;
        if (launchMode === "quick") {
          page = <QuickBobs27Config onBack={() => go("bobs_27_config")} onStart={(config) => go("bobs_27_play", { ...config, config })} />;
        } else if (launchMode === "arcade") {
          page = <Bobs27Config store={store} go={go} setTab={go} params={routeParams} />;
        } else {
          page = <GameModeEntryChoice title="BOB'S 27" tickerId="bobs_27" gameId="bobs_27" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} onBack={() => go("games")} onQuick={() => go("bobs_27_config", { launchMode: "quick" })} onArcade={() => go("bobs_27_config", { launchMode: "arcade" })} />;
        }
        break;
      }
      case "bobs_27_play":
        page = (
          <Bobs27Play
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "bobs_27", routeParams), options)
            }
          />
        );
        break;

      case "axe_local_play":
        page = <AxePlay key={String(routeParams?.resumeId||routeParams?.matchId||"")} store={store} go={go} params={routeParams} onFinish={(record)=>pushHistory(record as any,{navigate:false,confirmPersistence:true,suppressFailureAlert:true})}/>;
        break;
      case "axe_local_history":
      case "axe_local_stats":
        page = <AxeArchive key={tab} store={store} go={go} params={routeParams} stats={tab==="axe_local_stats"}/>;
        break;
      case "bowling_tenpin_play":
        page = <BowlingTenpinPlay key={String(routeParams?.resumeId||routeParams?.matchId||"")} store={store} go={go} params={routeParams} onFinish={(record)=>pushHistory(record as any,{navigate:false,confirmPersistence:true,suppressFailureAlert:true})}/>;
        break;
      case "bowling_tenpin_history":
        page = <BowlingTenpinHistory store={store} go={go} sportOverride="bowling" initialFilter={routeParams?.initialFilter} returnSection={routeParams?.returnSection}/>;
        break;
      case "bowling_tenpin_stats":
      case "bowling_tenpin_detail":
        page = <BowlingTenpinStats store={store} go={go} params={routeParams} detail={tab==="bowling_tenpin_detail"}/>;
        break;
      case "bowling_config": {
        const launchMode = String(routeParams?.launchMode || (routeParams?.quickParty ? "quick" : (routeParams?.config || routeParams?.resume || routeParams?.rec || routeParams?.mode === "bowling" ? "arcade" : "")));
        if (launchMode === "quick") page = <QuickPartyModeConfig modeId="bowling" title="BOWLING" params={routeParams} onBack={() => go("bowling_config")} onStart={(result) => go(result.route, result.params)} />;
        else if (launchMode === "arcade") page = <BowlingConfig store={store} go={go} setTab={go} params={routeParams} onBack={() => go("bowling_config")} />;
        else page = <GameModeEntryChoice title="BOWLING" gameId="bowling" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} subtitle="PARTIE RAPIDE OU EXPÉRIENCE ARCADE" onBack={() => go("games")} onQuick={() => go("bowling_config", { launchMode: "quick" })} onArcade={() => go("bowling_config", { launchMode: "arcade" })} />;
        break;
      }
      case "bowling_play":
        page = (
          <BowlingPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "bowling", routeParams), options)
            }
          />
        );
        break;

      case "scram_config":
        page = routeParams?.launchMode === "quick" ? <QuickScramConfig go={go} onBack={() => go("scram_config")} /> : <ScramConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "scram_play":
        page = (
          <ScramPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "scram", routeParams), options)
            }
          />
        );
        break;

      case "golf_config":
        page = routeParams?.launchMode === "quick" ? <QuickIndependentDartsConfig modeId="golf" go={go} onBack={() => go("games")} /> : <GolfConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "golf_play":
        // ✅ pass store so GolfPlay can resolve avatars (needed for the X01PlayV3-like header)
        page = <GolfPlay store={store} setTab={go} params={routeParams} onFinish={(m: any) => pushHistory(enrichOnlineMatchForHistory(m, "golf", routeParams))} />;
        break;

      case "baseball_config": {
        const launchMode = String(routeParams?.launchMode || (routeParams?.quickParty ? "quick" : (routeParams?.config || routeParams?.resume || routeParams?.rec || routeParams?.mode === "baseball" ? "arcade" : "")));
        if (launchMode === "quick") page = <QuickPartyModeConfig modeId="baseball" title="BASEBALL" params={routeParams} onBack={() => go("baseball_config")} onStart={(result) => go(result.route, result.params)} />;
        else if (launchMode === "arcade") page = <BaseballConfig store={store} go={go} setTab={go} params={routeParams} onBack={() => go("baseball_config")} />;
        else page = <GameModeEntryChoice title="BASEBALL" gameId="baseball" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} subtitle="PARTIE RAPIDE OU EXPÉRIENCE ARCADE" onBack={() => go("games")} onQuick={() => go("baseball_config", { launchMode: "quick" })} onArcade={() => go("baseball_config", { launchMode: "arcade" })} />;
        break;
      }
      case "baseball_play":
        page = (
          <BaseballPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "baseball", routeParams), options)
            }
          />
        );
        break;

      case "attrape_moi_config":
        page = <AttrapeMoiConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "attrape_moi_play":
        page = (
          <AttrapeMoiPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "attrape_moi", routeParams), options)
            }
          />
        );
        break;

      case "kilo_de_merde_config":
        page = <KiloDeMerdeConfig store={store} go={go} setTab={go} params={routeParams} onBack={() => go("games")} />;
        break;
      case "kilo_de_merde_play":
        page = <KiloDeMerdePlay store={store} go={go} setTab={go} params={routeParams} onFinish={(m: any, options?: { navigate?: boolean }) => pushHistory(enrichOnlineMatchForHistory(m, "kilo_de_merde", routeParams), options)} />;
        break;

      case "president_config": {
        const launchMode = String(routeParams?.launchMode || (routeParams?.quickParty ? "quick" : (routeParams?.config || routeParams?.resume || routeParams?.rec || routeParams?.mode === "president" ? "arcade" : "")));
        if (launchMode === "quick") page = <QuickPartyModeConfig modeId="president" title="PRÉSIDENT" params={routeParams} onBack={() => go("president_config")} onStart={(result) => go(result.route, result.params)} />;
        else if (launchMode === "arcade") page = <PresidentConfig store={store} go={go} setTab={go} params={routeParams} onBack={() => go("president_config")} />;
        else page = <GameModeEntryChoice title="PRÉSIDENT" subtitle="PARTIE RAPIDE OU EXPÉRIENCE ARCADE" onBack={() => go("games")} onQuick={() => go("president_config", { launchMode: "quick" })} onArcade={() => go("president_config", { launchMode: "arcade" })} />;
        break;
      }
      case "president_play":
        page = (
          <PresidentPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "president", routeParams), options)
            }
          />
        );
        break;

      case "game_170_config": {
        const launchMode = String(routeParams?.launchMode || "");
        if (launchMode === "quick") page = <QuickSimpleRoundsConfig modeId="game_170" onBack={() => go("game_170_config")} onStart={(params) => go("game_170_play", params)} />;
        else if (launchMode === "arcade" || routeParams?.resume || routeParams?.config) page = <Game170Config store={store} setTab={go} params={routeParams} />;
        else page = <GameModeEntryChoice title="170" tickerId="game_170" gameId="v170" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} onBack={() => go("games")} onQuick={() => go("game_170_config", { ...routeParams, launchMode: "quick" })} onArcade={() => go("game_170_config", { ...routeParams, launchMode: "arcade" })} />;
        break;
      }
      case "game_170_play":
        page = <Game170Play setTab={go} params={routeParams} />;
        break;

      case "football_config":
        page = <FootballConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "football_play":
        page = (
          <FootballPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "football", routeParams), options)
            }
          />
        );
        break;

      case "batard_config":
        // ✅ pass store like other configs (needed for local profiles + active profile)
        page = <BatardConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "batard_play":
        // ✅ pass store so play screen can resolve profiles/avatars consistently
        page = <BatardPlay store={store} setTab={go} params={routeParams} onFinish={(m: any) => pushHistory(enrichOnlineMatchForHistory(m, "batard", routeParams))} />;
        break;

      case "fun_gages_config":
        page = <FunGagesConfig setTab={go} params={routeParams} />;
        break;
      case "fun_gages_play":
        page = <FunGagesPlay setTab={go} params={routeParams} />;
        break;

      case "capital_config":
        page = <CapitalConfig setTab={go} go={go} store={store} params={routeParams} />;
        break;
      case "capital_play":
        // CAPITAL persiste déjà la partie via sa file History V4. Ce callback
        // n'arrive qu'après confirmation de cette écriture et ne doit JAMAIS
        // redéclencher pushHistory (double upsert concurrent du même match).
        page = <CapitalPlay setTab={go} go={go} store={store} params={routeParams} onFinish={(m: any) => {
          if (!m?.id || String(m?.status) !== "finished") return;
          // Comptabiliser la partie pour la monétisation après le commit local,
          // comme les autres modes, sans provoquer une seconde écriture V4.
          try { markCompletedMatchForAds(String(m.id), "capital"); } catch {}
          try { recordProfileUsageFromMatch(m, "capital", safeArray(store?.profiles)); } catch {}
          setStore((previous) => {
            const history = [...((previous as any).history ?? [])];
            const index = history.findIndex((row: any) => String(row?.id || row?.matchId) === String(m.id));
            if (index >= 0) history[index] = m;
            else history.unshift(m);
            const next = { ...previous, history } as Store;
            scheduleStorePersist(next);
            return next;
          });
        }} />;
        break;

      case "loterie_config":
        page = <LoterieConfig setTab={go} go={go} store={store} params={routeParams} />;
        break;
      case "loterie_play":
        page = <LoteriePlay setTab={go} go={go} store={store} params={routeParams} onFinish={(m: any) => pushHistory(enrichOnlineMatchForHistory(m, "loterie", routeParams), { navigate: false })} />;
        break;

      case "jdc_config": {
        const launchMode = String(routeParams?.launchMode || "");
        if(launchMode==="quick") page=<JdcQuickConfig modeId="jdc" onBack={()=>go("jdc_config")} onStart={params=>go("jdc_play",params)} />;
        else if(launchMode==="arcade"||routeParams?.resume||routeParams?.config) page=<JdcConfig store={store} setTab={go} params={routeParams}/>;
        else page=<GameModeEntryChoice title="JDC" tickerId="jdc" gameId="jdc" onBack={()=>go("games")} onQuick={()=>go("jdc_config",{launchMode:"quick"})} onArcade={()=>go("jdc_config",{launchMode:"arcade"})}/>;
        break;
      }
      case "jdc_play":
        page=<JdcPlay setTab={go} params={routeParams}/>;
        break;
      case "happy_mille_config": {
        const launchMode = String(routeParams?.launchMode || "");
        if (launchMode === "quick") page = <QuickSimpleRoundsConfig modeId="happy_mille" onBack={() => go("happy_mille_config")} onStart={(params) => go("happy_mille_play", params)} />;
        else if (launchMode === "arcade" || routeParams?.resume || routeParams?.config) page = <HappyMilleConfig store={store} setTab={go} params={routeParams} />;
        else page = <GameModeEntryChoice title="HAPPY MILLE" tickerId="happy_mille" gameId="happy_mille" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} onBack={() => go("games")} onQuick={() => go("happy_mille_config", { ...routeParams, launchMode: "quick" })} onArcade={() => go("happy_mille_config", { ...routeParams, launchMode: "arcade" })} />;
        break;
      }
      case "happy_mille_play":
        page = <HappyMillePlay setTab={go} params={routeParams} />;
        break;

      case "rugby_config":
        page = <RugbyConfig setTab={go} params={routeParams} />;
        break;
      case "rugby_play":
        page = <RugbyPlay setTab={go} params={routeParams} />;
        break;

      case "departements_config":
        page = <DepartementsConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "departements_play":
        page = <DepartementsPlay store={store} go={go} setTab={go} params={routeParams} onFinish={(m: any) => pushHistory(enrichOnlineMatchForHistory(m, "territories", routeParams))} />;
        break;

      case "spider_config":
        page = routeParams?.spiderChallenge ? <SpiderChallenge store={store} go={go} params={routeParams} /> : routeParams?.launchMode === "quick" || routeParams?.launchMode === "arcade"
          ? <SpiderConfig store={store} go={go} setTab={go} params={routeParams} />
          : <GameModeEntryChoice
              title="SPIDER" tickerId="spider" gameId="spider"
              subtitle="PARTIE RAPIDE OU EXPÉRIENCE ARCADE"
              onOpenRelatedGame={id => { const target = dartsFamilyGameNavigation(id); if (target) go(target.tab as Tab, target.params); }}
              onBack={() => go("games")}
              onQuick={() => go("spider_config", { launchMode: "quick" })}
              onArcade={() => go("spider_config", { launchMode: "arcade" })}
            />;
        break;
      case "spider_play":
        page = <SpiderPlay store={store} go={go} setTab={go} params={routeParams} onFinish={(m: any, options?: any) => pushHistory(enrichOnlineMatchForHistory(m, "spider", routeParams), options)} />;
        break;

      case "darts_firefighter_config":
        page = <DartsFirefighterConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "darts_firefighter_play":
        page = <DartsFirefighterPlay store={store} go={go} setTab={go} params={routeParams} onFinish={(m: any, options?: any) => pushHistory(enrichOnlineMatchForHistory(m, "darts_firefighter", routeParams), options)} />;
        break;

      case "darts_poker_config":
        page = <DartsPokerConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "darts_poker_play":
        page = (
          <DartsPokerPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "darts_poker", routeParams), options)
            }
          />
        );
        break;

      case "cargo_config":
        page = <CargoConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "cargo_play":
        page = (
          <CargoPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "cargo", routeParams), options)
            }
          />
        );
        break;

      case "ocean_control_config":
        page = <OceanControlConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "ocean_control_play":
        page = (
          <OceanControlPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "ocean_control", routeParams), options)
            }
          />
        );
        break;

      case "castle_config":
        page = <CastleConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "castle_play":
        page = (
          <CastlePlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "castle", routeParams), options)
            }
          />
        );
        break;

      case "gotcha_config":
        page = <GotchaConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "gotcha_play":
        page = (
          <GotchaPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "gotcha", routeParams), options)
            }
          />
        );
        break;

      case "hare_hounds_config":
        page = <HareHoundsConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "hare_hounds_play":
        page = (
          <HareHoundsPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "hare_hounds", routeParams), options)
            }
          />
        );
        break;

      case "pendu_config":
        page = <PenduConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "pendu_play":
        page = (
          <PenduPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "pendu", routeParams), options)
            }
          />
        );
        break;

      case "menteur_config":
        page = <MenteurConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "menteur_play":
        page = (
          <MenteurPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "menteur", routeParams), options)
            }
          />
        );
        break;

      case "crados_config":
        page = <CradosConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "crados_play":
        page = (
          <CradosPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "crados", routeParams), options)
            }
          />
        );
        break;

      case "bss_king_config": {
        const launchMode = routeParams?.launchMode === "quick" ? "quick" : routeParams?.launchMode === "arcade" ? "arcade" : null;
        if (launchMode) {
          page = <BssKingConfig store={store} go={go} setTab={go} params={{ ...routeParams, launchMode }} />;
        } else {
          page = <GameModeEntryChoice
            title="BSS KING"
            subtitle="PARTIE RAPIDE OU EXPÉRIENCE ARCADE"
            onBack={() => go("games")}
            onQuick={() => go("bss_king_config", { launchMode: "quick" })}
            onArcade={() => go("bss_king_config", { launchMode: "arcade" })}
          />;
        }
        break;
      }
      case "bss_king_play":
        page = (
          <BssKingPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "bss_king", routeParams), options)
            }
          />
        );
        break;

      case "fifty_one_by_five_config":
        page = <FiftyOneByFiveConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "fifty_one_by_five_play":
        page = (
          <FiftyOneByFivePlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "fifty_one_by_five", routeParams), options)
            }
          />
        );
        break;

      case "looper_config":
        page = <LooperConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "looper_play":
        page = (
          <LooperPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "looper", routeParams), options)
            }
          />
        );
        break;

      case "call_three_config":
        page = <CallThreeConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "call_three_play":
        page = (
          <CallThreePlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "call_three", routeParams), options)
            }
          />
        );
        break;

      case "steeplechase_config":
        page = <SteeplechaseConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "steeplechase_play":
        page = (
          <SteeplechasePlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "steeplechase", routeParams), options)
            }
          />
        );
        break;

      case "ptit_hun_config":
        page = <PtitHunConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "ptit_hun_play":
        page = (
          <PtitHunPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "ptit_hun", routeParams), options)
            }
          />
        );
        break;

      case "closest_center_config":
        page = <ClosestCenterConfig store={store} go={go} setTab={go} params={routeParams} />;
        break;
      case "closest_center_history_detail":
        page = <ClosestCenterHistoryDetail store={store} go={go} setTab={go} params={routeParams} />;
        break;

      case "closest_center_play":
        page = (
          <ClosestCenterPlay
            store={store}
            go={go}
            setTab={go}
            params={routeParams}
            onFinish={(m: any, options?: { navigate?: boolean }) =>
              pushHistory(enrichOnlineMatchForHistory(m, "closest_center", routeParams), options)
            }
          />
        );
        break;

      case "enculette_config": {
        const launchMode = String(routeParams?.launchMode || "");
        if (launchMode === "quick") page = <QuickSimpleRoundsConfig modeId="enculette" onBack={() => go("enculette_config")} onStart={(params) => go("enculette_play", params)} />;
        else if (launchMode === "arcade" || routeParams?.resume || routeParams?.config) page = <EnculetteConfig setTab={go} params={routeParams} />;
        else page = <GameModeEntryChoice title="ENCULETTE" tickerId="enculette" gameId="enculette" onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }} onBack={() => go("games")} onQuick={() => go("enculette_config", { ...routeParams, launchMode: "quick" })} onArcade={() => go("enculette_config", { ...routeParams, launchMode: "arcade" })} />;
        break;
      }
      case "enculette_play":
        page = <EnculettePlay setTab={go} params={routeParams} />;
        break;

      case "darts_mode_config": {
        const gameId = routeParams?.gameId;
        page = <DartsModeConfig store={store} go={go} gameId={gameId} params={routeParams} />;
        break;
      }

      case "darts_mode_play": {
        const gameId = routeParams?.gameId;
        const cfg = routeParams?.config;
        page = <DartsModePlay go={go} gameId={gameId} config={cfg} />;
        break;
      }

      case "wave61_config":
        page = <Wave61Config store={store} go={go} params={routeParams} />;
        break;

      case "wave61_play":
        page = <Wave61Play store={store} go={go} params={routeParams} />;
        break;

      // Point d'entrée commun des cartes Darts sans sélecteur natif.
      // Le routeur conserve les paramètres d'origine (gameId / variantId / preset).
      case "darts_entry_choice": {
        const destination = String(routeParams?.destination || "");
        const gameId = String(routeParams?.gameId || "");
        const entryTitle = String(routeParams?.entryTitle || gameId || "DARTS");
        const destinationParams = { ...(routeParams?.destinationParams || {}) };
        const openConfig = (launchMode: "quick" | "arcade") => {
          if (!destination || destination === "darts_entry_choice") return;
          // La plupart des jeux historiques n'ont pas encore de moteur Quick
          // distinct. On transmet le choix sans imposer des joueurs temporaires
          // incompatibles avec leurs moteurs de configuration.
          go(destination as Tab, { ...destinationParams, launchMode, entryChoicePassed: true });
        };
        page = <GameModeEntryChoice
          title={entryTitle}
          tickerId={gameId}
          gameId={gameId}
          onOpenRelatedGame={id => { const target=dartsFamilyGameNavigation(id); if(target) go(target.tab as Tab,target.params); }}
          onBack={() => go("games", { gamesView: "all", gamesCategory: routeParams?.gamesCategory || "classic" })}
          onQuick={() => openConfig("quick")}
          onArcade={() => openConfig("arcade")}
        />;
        break;
      }

      case "mode_not_ready":
        page = <ModeNotReady go={go} params={routeParams} />;
        break;

      default:
        page = <GameSelect go={go} />;
    }
  }

  // ============================================================
  // ✅ FULLSCREEN (BottomNav MASQUÉE) — DARTS GAMEPLAYS
  // Objectif: libérer l'espace (keypad) pendant les parties.
  // ============================================================
  const HIDE_BOTTOM_NAV_TABS = new Set<Tab>([
    // Hub
    "gameSelect",

    // Darts (play)
    "x01",
    "x01_play_v3",
    "x01_device_camera",
    "closest_center_device_camera",
    "cricket",
    "killer_play",
    "shanghai_play",
    "warfare_play",
    "battle_royale_play",
    "five_lives_play",
    "gros_6_play",
    "training_x01_play",
    "challenge_perfect_segments",
    "training_perfect_segments",
    "training_clock",

    // ✅ NEW: Darts modes (play) — plein écran
    "halve_it_play",
    "count_up_play",
    "prisoner_play",
    "super_bull_play",
    "shooter_play",
    "darts_racer_play",
    "loterie_play",
    "top_10_play",
    "tic_tac_toe_play",
    "knockout_play",
    "bobs_27_play",
    "bowling_play",
    "axe_local_play",
    "bowling_tenpin_play",
    "scram_play",
    "golf_play",
    "baseball_play",
    "attrape_moi_play",
    "president_play",
    "game_170_play",
    "football_play",
    "batard_play",
    "capital_play",
    "jdc_play",
    "happy_mille_play",
    "rugby_play",
    "departements_play",
    "darts_firefighter_play",
    "spider_play",
    "darts_poker_play",
    "cargo_play",
    "ocean_control_play",
    "castle_play",
    "gotcha_play",
    "hare_hounds_play",
    "crados_play",
    "bss_king_play",
    "challenge_play",
    "challenge_leaderboard",
    "fifty_one_by_five_play",
    "looper_play",
    "call_three_play",
    "steeplechase_play",
    "ptit_hun_play",
    "enculette_play",
    "wave61_play",

    // Tournois: match en cours (plein écran)
    "tournament_match_play",

    // ✅ Ping-Pong (play) — plein écran
    "pingpong_play",

    // ✅ Mölkky (play) — plein écran
    "molkky_play",
  ]);

  // ✅ Les sorties Cast / Viewer sont lancées en amont depuis le bottom nav Écrans.
  // Aucun dock flottant n’est affiché pendant les parties : les snapshots partent silencieusement vers les sorties déjà actives.



  const AUTH_SHELL_TABS = new Set<Tab>([
    "auth_callback",
    "auth_reset",
    "auth_forgot",
    "auth_start",
    "account_start",
    "auth_v7_login",
    "auth_v7_signup",
  ] as any);

  const LANDSCAPE_HEADER_DOCK_TABS = new Set<Tab>([
    "home",
    "live",
    "organization_home",
    "agenda",
    "messages",
    "profiles",
    "games",
    "tournaments",
    "online",
    "online_clubs",
    "friends",
    "stats",
    "settings",
    "cast_host",
    // Sous-menus déjà convertis au shell paysage
    "tournament_list",
    "tournament_create",
    "statsHub",
    "statsDetail",
    "stats_leaderboards",
    "x01_records",
  ] as any);

  const gameRouteName = String(tab || "");
  const isGameMenuRoute =
    gameRouteName.endsWith("_menu") ||
    gameRouteName === "petanque.menu";
  const DARTS_CONFIG_TABS = new Set<string>([
    "x01setup", "x01_config_v3", "x01_online_setup",
    "killer", "killer_config", "five_lives_config", "gros_6_config", "warfare_config",
    "halve_it_config", "count_up_config", "prisoner_config", "super_bull_config",
    "shooter_config", "darts_racer_config", "tic_tac_toe_config", "knockout_config",
    "bobs_27_config", "bowling_config", "scram_config", "golf_config",
    "baseball_config", "attrape_moi_config", "president_config", "kilo_de_merde_config", "game_170_config",
    "football_config", "batard_config", "fun_gages_config", "capital_config",
    "loterie_config", "jdc_config", "happy_mille_config", "rugby_config", "departements_config",
    "darts_firefighter_config", "spider_config", "darts_poker_config", "cargo_config",
    "ocean_control_config", "castle_config", "gotcha_config", "hare_hounds_config",
    "pendu_config", "menteur_config", "crados_config", "bss_king_config", "fifty_one_by_five_config",
    "looper_config", "call_three_config", "steeplechase_config", "ptit_hun_config", "closest_center_config", "enculette_config",
    "darts_mode_config", "wave61_config",
    // Ces routes historiques sont elles aussi des écrans CONFIG.
    "shanghai", "battle_royale", "training_x01"
  ]);
  const isGameConfigRoute = DARTS_CONFIG_TABS.has(gameRouteName) || gameRouteName.endsWith("_config");
  const isGamePlayRoute =
    gameRouteName === "x01" ||
    gameRouteName === "x01_play_v3" ||
    (gameRouteName === "cricket" && ["arcade", "quick_play"].includes(String(routeParams?.launchMode || ""))) ||
    gameRouteName.endsWith("_play") ||
    gameRouteName === "darts_mode_play";
  // Toutes les configs Darts passent désormais par le contrat paysage "config-guided".
  // Les pages déjà modernes gardent leur propre moteur Guidée/Complète ; les legacy
  // reçoivent le guide universel ci-dessous.
  const isGuidedGameConfigRoute = DARTS_CONFIG_TABS.has(gameRouteName);

  const NATIVE_GUIDED_DARTS_CONFIG_TABS = new Set<string>([
    "x01_config_v3", "gros_6_config", "darts_firefighter_config", "spider_config", "darts_poker_config",
    "cargo_config", "ocean_control_config", "castle_config", "gotcha_config",
    "hare_hounds_config", "pendu_config", "menteur_config", "crados_config", "bss_king_config",
    "fifty_one_by_five_config", "looper_config", "call_three_config", "steeplechase_config", "ptit_hun_config", "closest_center_config",
    "halve_it_config", "prisoner_config", "super_bull_config", "shooter_config", "darts_racer_config",
    "bobs_27_config", "bowling_config", "baseball_config", "attrape_moi_config",
    "president_config", "kilo_de_merde_config", "capital_config", "loterie_config", "departements_config",
    "football_config"
  ]);
  // Une page Partie rapide / Arcade n'est PAS une configuration : aucune
  // barre Guidée / Complète ne doit être injectée avant le choix du joueur.
  const isDartsEntryChoice = React.isValidElement(page) && page.type === GameModeEntryChoice;
  const needsUniversalDartsConfigGuide =
    !isDartsEntryChoice &&
    gameRouteName !== "golf_config" && // Golf possède sa navigation guidée/complète native : aucun second bandeau.
    gameRouteName !== "five_lives_config" && // 5 VIES possède désormais un parcours natif : éviter le double guide.
    routeParams?.launchMode !== "quick" &&
    DARTS_CONFIG_TABS.has(gameRouteName) &&
    !NATIVE_GUIDED_DARTS_CONFIG_TABS.has(gameRouteName) &&
    gameRouteName !== "x01_online_setup" && gameRouteName !== "x01setup";
  const gameLandscapeKind = isGameMenuRoute
    ? "menu"
    : isGameConfigRoute
      ? (isGuidedGameConfigRoute ? "config-guided" : "config-split")
      : isGamePlayRoute
        ? "play"
        : undefined;

  const isAuthShell = AUTH_SHELL_TABS.has(tab);
  const isStandaloneCompanion = isStandalonePublicHash(String(window.location.hash || "")) || tab === "x01_device_camera" || tab === "closest_center_device_camera" || tab === "public_landing" || tab === "organization_public_shop";
  // OFFLINE-FIRST WAVE 2 : le chrome principal appartient au mode LOCAL,
  // pas au compte cloud. BottomNav / Awena / sélecteur de sport restent donc
  // disponibles même sans réseau ou sans session. Les routes réellement ONLINE
  // sont filtrées séparément par AppGate.
  const appChromeAllowed =
    !isAuthShell &&
    !isStandaloneCompanion && tab !== "kids";
  const globalTopNavAllowed = appChromeAllowed && !["cast_room", "viewer_display", "spectator"].includes(String(tab));
  const showSportQuickSwitch = (tab === "home" || tab === "organization_home") && appChromeAllowed;
  const landscapeHeaderDocked = LANDSCAPE_HEADER_DOCK_TABS.has(tab) || isGameConfigRoute || (isGamePlayRoute && isLandscapeViewport);
  // Règle paysage globale : la BottomNav devient normalement une rail verticale pendant PLAY.
  // P’TIT 1 fait exception : son écran de jeu exploite toute la largeur disponible en paysage,
  // comme en portrait, afin de préserver le couple panneau joueur + keypad sans débordement.
  const forceFullscreenPlay = tab === "spider_play" || (tab === "cricket" && isGamePlayRoute) || tab === "ptit_hun_play" || (tab === "cricket" && ["arcade", "quick_play"].includes(String(routeParams?.launchMode || "")) && (String(routeParams?.variantId || "").toLowerCase() === "extended" || routeParams?.quickExtended === true)) || (tab === "bss_king_play" && isLandscapeViewport);
  const showBottomNav = tab !== "live" && appChromeAllowed && !forceFullscreenPlay && !isGamePlayRoute &&
    !(isSamsungTvNativeApp && isGamePlayRoute) &&
    (!HIDE_BOTTOM_NAV_TABS.has(tab) || (isGamePlayRoute && isLandscapeViewport));


  return (
    <CrashCatcher>
      <>
        {/* V245: Viewer hooks live in their own React component, not in App's hook chain. */}
        <ViewerInteractiveBridgeHost {...viewerBridgeProps} />
        <MobileErrorOverlay />
        {tab !== "kids" && choiceStartOrderPending && (choiceStartOrderPending.doublesConfig ?
          <X01DoublesPreMatchModal key={choiceStartOrderPending.doublesConfig.id} config={choiceStartOrderPending.doublesConfig}
            onCancel={() => setChoiceStartOrderPending(null)}
            onConfirm={(resolved) => {
              const pending = choiceStartOrderPending;
              choiceStartOrderCurrentConfig.current = resolved;
              setX01ConfigV3(resolved);
              setChoiceStartOrderPending(null);
              choiceStartOrderBypassRef.current = true;
              try { go(pending.next, pending.params); } finally { choiceStartOrderBypassRef.current = false; }
            }} /> : choiceStartOrderPending.error ?
          <div role="alertdialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 2147482000, display: 'grid', placeItems: 'center', background: '#000c', padding: 16 }}>
            <div style={{ maxWidth: 420, background: '#162436', padding: 24, borderRadius: 16, color: 'white' }}>
              <h2>Ordre de départ</h2>
              <p>Impossible de retrouver les participants sélectionnés pour ce mode. La partie ne sera pas modifiée.</p>
              <button type="button" onClick={() => setChoiceStartOrderPending(null)}>RETOUR À LA CONFIGURATION</button>
              <button type="button" onClick={() => { const pending = choiceStartOrderPending; setChoiceStartOrderPending(null); choiceStartOrderBypassRef.current = true; try { go(pending.next, pending.params); } finally { choiceStartOrderBypassRef.current = false; } }}>DÉMARRER SANS CHANGER L’ORDRE</button>
            </div>
          </div> :
          <ChoiceStartOrderModal mode={choiceStartOrderPending.mode} participants={choiceStartOrderPending.participants} teams={[...((choiceStartOrderPending.isX01V3 ? choiceStartOrderCurrentConfig.current?.teams : undefined) || []), ...((choiceStartOrderPending.params as any)?.config?.teams || []), ...((choiceStartOrderPending.params as any)?.teams || []), ...((choiceStartOrderPending.params as any)?.config?.teamConfigs || []), ...((choiceStartOrderPending.params as any)?.teamConfigs || []), ...((store as any)?.teams || [])]} tickerHints={choiceStartOrderPending.tickerHints || []} onCancel={() => setChoiceStartOrderPending(null)} onConfirm={(ids) => {
            const pending = choiceStartOrderPending;
            if (pending.isX01V3) setX01ConfigV3((prev: any) => applyChosenStartOrder(prev, ids));
            const nextParams = applyChosenStartOrder(pending.params || {}, ids);
            setChoiceStartOrderPending(null);
            choiceStartOrderBypassRef.current = true;
            try { go(pending.next, nextParams); } finally { choiceStartOrderBypassRef.current = false; }
          }} />)}

        {tab !== "kids" && <GlobalMessengerCallBridge />}
        {activeSport === "darts" && tab !== "kids" && !isThemePreviewFrame && !loading && !!(store as any)?.activeProfileId && ((store as any)?.profiles || []).some((p: any) => String(p?.id) === String((store as any).activeProfileId)) && (
          <React.Suspense fallback={null}>
            <GlobalCollectibleUnlockNotifier
              key={String((store as any).activeProfileId)}
              profileId={String((store as any).activeProfileId)}
              persistedUnlocks={((store as any)?.profiles || []).find((p: any) => String(p?.id) === String((store as any).activeProfileId))?.collectibleCards?.unlocks || {}}
              onPersistUnlocks={persistGlobalCollectibleUnlocks}
            />
          </React.Suspense>
        )}
        {showSportQuickSwitch && (
          <SportQuickSwitch
            collisionKey={String(tab)}
            landscapeHeaderDocked={landscapeHeaderDocked}
            onAfterSwitch={() => {
              if (["home", "live", "organization_home", "games", "stats", "statsHub", "tournaments"].includes(tab)) return;
              go("home");
            }}
          />
        )}

        <div
          className={`container dc-themed-route dc-themed-route--${themePageScope}`}
          data-msc-route={String(tab)}
          data-msc-game-screen={isGameMenuRoute ? "menu" : isGameConfigRoute ? "config" : isGamePlayRoute ? "play" : undefined}
          data-msc-game-layout={gameLandscapeKind}
          data-mss-bottom-nav-visible={showBottomNav ? "1" : "0"}
          style={{
            paddingBottom: tab === "kids" || tab === "training_perfect_segments" || tab === "challenge_perfect_segments" ? 12 : 88,
            // Les sélecteurs Compte/Organisation et Sport sont désormais des médaillons
            // flottants anti-collision : plus de barre réservée en haut de page.
            paddingTop: undefined,
            minHeight: "100dvh",
            background: routedPageBackground,
            backgroundAttachment: themePageScope === "full" ? "fixed" : undefined,
            backgroundPosition: "center top",
            backgroundSize: "cover",
          }}
        >
          <LandscapePageFitBridge routeKey={String(tab)} />
          <PlayLandscapeAutoLayout active={isGamePlayRoute} />


          <AppGate go={go} tab={tab}>
            <React.Suspense fallback={<div className="container" style={{ padding: 16, color: "#cfe48b" }}>Chargement…</div>}>
              {needsUniversalDartsConfigGuide ? (
                <DartsConfigGuideBoundary route={gameRouteName}>{page}</DartsConfigGuideBoundary>
              ) : page}
            </React.Suspense>
          </AppGate>
        </div>

        {tab !== "kids" && !isThemePreviewFrame && <NavigationBackgroundMusic route={String(tab)} musicUiAllowed={globalTopNavAllowed} gameplayActive={isGamePlayRoute} go={go} organizationMode={organizationMode} organizationId={activeOrganizationId} />}

        {appChromeAllowed && (tab === "home" || tab === "organization_home") && !HIDE_BOTTOM_NAV_TABS.has(tab) && (
          <React.Suspense fallback={null}>
            <OrganizationWorkspaceSwitcher go={go} currentTab={String(tab)} />
          </React.Suspense>
        )}

        {appChromeAllowed && (
          <AwenaOverlay
            route={String(tab)}
            sport={String(activeSport || "")}
            sportMode={String(routeParams?.mode || routeParams?.cfg?.mode || "")}
            go={go}
            landscapeHeaderDocked={landscapeHeaderDocked}
            hideFloatingLauncher={globalTopNavAllowed}
            inGame={!showBottomNav && HIDE_BOTTOM_NAV_TABS.has(tab) && tab !== "gameSelect"}
          />
        )}

        {/* Navigation totalement absente tant qu'aucune session n'est active. */}
        {showBottomNav && (
          <BottomNav
            value={tab as any}
            onChange={(k: any) => go(k, { ...(organizationMode ? { organizationId: activeOrganizationId, workspaceMode: true } : {}), ...(k === "games" && isPrecisionSport(activeSport) ? { precisionSport: activeSport } : {}) })}
            sportOverride={activeSport}
            organizationMode={organizationMode}
            globalControlsMoved={!isThemePreviewFrame && globalTopNavAllowed}
          />
        )}

        {appChromeAllowed && (
          <RunningActiveSessionDock currentRoute={String(tab)} currentSport={String(activeSport || "")} go={go} />
        )}

        {tab !== "kids" && !isThemePreviewFrame && <SWUpdateBanner />}
      </>
    </CrashCatcher>
  );
}

/* --------------------------------------------
   🔒 APP GATE — NE BLOQUE QUE LES PAGES ONLINE "post-login"
   ✅ V7: compte unique -> useAuthOnline()
-------------------------------------------- */
function AccountSyncBanner() {
  const awena = useAwenaOptional();
  const [sync, setSync] = React.useState<any>(null);
  const [busy, setBusy] = React.useState(false);
  const [decisionError, setDecisionError] = React.useState("");
  const [showConflictDetails, setShowConflictDetails] = React.useState(false);
  const spokenConflictRef = React.useRef("");

  React.useEffect(() => {
    let hideTimer: number | null = null;
    const completedUsers = new Set<string>();
    const onSync = (event: any) => {
      const detail = event?.detail || {};
      const uid = String(detail.userId || "");
      const phase = String(detail.phase || "");
      if (phase !== "conflict" && uid && completedUsers.has(uid)) return;
      if (hideTimer) { window.clearTimeout(hideTimer); hideTimer = null; }
      setSync(detail);
      setDecisionError("");
      if (phase !== "conflict") setShowConflictDetails(false);
      if (phase === "done") {
        if (uid) completedUsers.add(uid);
        hideTimer = window.setTimeout(() => setSync(null), 650);
      } else if (phase === "error") {
        hideTimer = window.setTimeout(() => setSync(null), 5000);
      }
    };
    window.addEventListener("msc:account-sync", onSync as EventListener);
    // Le bootstrap Auth peut détecter un conflit quelques millisecondes avant
    // que la bannière soit montée. On rejoue alors le conflit en attente afin
    // que la validation OUI/NON soit toujours visible au lancement.
    window.setTimeout(() => { try { replayPendingAccountSyncConflict(); } catch {} }, 80);
    return () => {
      window.removeEventListener("msc:account-sync", onSync as EventListener);
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, []);

  const conflict = sync?.phase === "conflict" ? sync.conflict : null;
  React.useEffect(() => {
    if (!conflict || !awena) return;
    const key = `${String(sync?.userId || "")}|${String(conflict?.source || "")}|${String(conflict?.updatedAt || "")}`;
    if (!key || spokenConflictRef.current === key) return;
    spokenConflictRef.current = key;
    void awena.say("Nous avons détecté une sauvegarde différente. Veux-tu synchroniser cet appareil avec cette sauvegarde ?", `account-sync-${Date.now()}`);
  }, [conflict, sync?.userId, awena]);

  if (!sync) return null;
  const pct = Math.max(0, Math.min(100, Number(sync.progress || 0)));
  const failed = sync.phase === "error";

  const decide = async (action: "remote" | "local") => {
    if (busy) return;
    setBusy(true);
    setDecisionError("");
    try {
      await resolveAccountSyncConflict(String(sync.userId || ""), action);
    } catch (error: any) {
      setDecisionError(String(error?.message || "Impossible d'appliquer ce choix."));
    } finally {
      setBusy(false);
    }
  };

  if (conflict) {
    return (
      <div style={{ position:"fixed", zIndex:2147482500, inset:0, display:"grid", placeItems:"center", padding:16, background:"rgba(0,4,10,.52)", pointerEvents:"auto" }}>
        <div role="dialog" aria-modal="true" aria-label="Dialogue de synchronisation Awena" style={{ width:"min(92vw,460px)", maxHeight:"calc(100dvh - 28px)", overflow:"hidden", borderRadius:24, padding:18, color:"#effcff", background:"linear-gradient(180deg,rgba(5,19,32,.99),rgba(3,9,17,.99))", border:"1px solid rgba(42,229,255,.68)", boxShadow:"0 22px 70px rgba(0,0,0,.65),0 0 28px rgba(34,220,255,.14)" }}>
          <div style={{ display:"flex", gap:13, alignItems:"center" }}>
            <div style={{ width:62, height:62, flex:"0 0 62px", borderRadius:"50%", overflow:"hidden", border:"2px solid rgba(77,243,255,.8)", boxShadow:"0 0 22px rgba(77,243,255,.28)" }}>
              <img src="/awena/awena-avatar.webp" alt="Awena" style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}} />
            </div>
            <div>
              <div style={{fontSize:12,fontWeight:900,color:"#55eaff",letterSpacing:.5}}>AWENA</div>
              <div style={{fontSize:18,fontWeight:950,marginTop:2}}>J’ai trouvé une sauvegarde différente</div>
            </div>
          </div>

          <div style={{marginTop:16,padding:"14px 15px",borderRadius:16,background:"rgba(255,255,255,.055)",border:"1px solid rgba(255,255,255,.08)",fontSize:14,lineHeight:1.5,color:"#e2f2f7"}}>
            Nous avons détecté une sauvegarde différente de cet appareil. Vérifie son contenu avant de choisir.
          </div>

          {(() => {
            const remote = conflict.remoteSummary || {};
            const local = conflict.localSummary || {};
            const remoteMatches = Math.max(Number(remote.matches || 0), Number(remote.historyRows || 0));
            const localMatches = Math.max(Number(local.matches || 0), Number(local.historyRows || 0));
            const remoteStats = Number(remote.statsMatches || remote.statsBlocks || 0);
            const localStats = Number(local.statsMatches || local.statsBlocks || 0);
            const remoteMedia = Number(remote.mediaRefs || remote.images || 0);
            const localMedia = Number(local.mediaRefs || local.images || 0);
            const remoteTeams = Number(remote.teams || 0);
            const localTeams = Number(local.teams || 0);
            const parsedDate = conflict.updatedAt ? new Date(conflict.updatedAt) : null;
            const dateText = parsedDate && !Number.isNaN(parsedDate.getTime())
              ? parsedDate.toLocaleString(undefined, { dateStyle:"medium", timeStyle:"short" })
              : String(conflict.updatedAt || "Date inconnue");
            const bytes = Number(remote.bytes || 0);
            const sizeText = bytes > 0 ? `${(bytes / 1024 / 1024).toFixed(bytes >= 10 * 1024 * 1024 ? 1 : 2)} Mo` : "Taille inconnue";
            const sourceLabel = String(conflict.label || conflict.source || "Sauvegarde distante");
            const rows = [
              ["Profils", Number(local.profiles || 0), Number(remote.profiles || 0)],
              ["Parties", localMatches, remoteMatches],
              ["Stats", localStats, remoteStats],
              ["Équipes", localTeams, remoteTeams],
              ["Médias", localMedia, remoteMedia],
            ] as Array<[string,number,number]>;
            const changed = rows.filter(([,l,r]) => l !== r);
            return <>
              <div style={{marginTop:12,padding:"12px 13px",borderRadius:15,background:"rgba(38,222,255,.07)",border:"1px solid rgba(52,226,255,.28)"}}>
                <div style={{fontSize:11,fontWeight:950,color:"#55eaff",letterSpacing:.4}}>SAUVEGARDE DISTANTE TROUVÉE</div>
                <div style={{fontSize:14,fontWeight:950,marginTop:3}}>{sourceLabel}</div>
                <div style={{fontSize:12,color:"#c3d9df",marginTop:5}}><b style={{color:"#fff"}}>{dateText}</b> · {sizeText}</div>
                <div style={{fontSize:11,color:"#b9d4dc",marginTop:5}}>{Number(remote.profiles || 0)} profils · {remoteMatches} parties · {remoteStats} stats</div>
              </div>

              <button type="button" onClick={()=>setShowConflictDetails(true)} style={{width:"100%",marginTop:10,cursor:"pointer",padding:"11px 12px",borderRadius:13,border:"1px solid rgba(85,234,255,.42)",background:"rgba(85,234,255,.08)",color:"#74efff",fontWeight:950}}>
                VOIR DÉTAILS
              </button>

              {showConflictDetails && (
                <div onClick={()=>setShowConflictDetails(false)} style={{position:"fixed",zIndex:2147482600,inset:0,display:"grid",placeItems:"center",padding:14,background:"rgba(0,4,10,.76)"}}>
                  <div onClick={(e)=>e.stopPropagation()} style={{width:"min(94vw,560px)",maxHeight:"82dvh",display:"flex",flexDirection:"column",overflow:"hidden",borderRadius:20,background:"#06111d",border:"1px solid rgba(85,234,255,.55)",boxShadow:"0 22px 70px rgba(0,0,0,.72)",color:"#effcff"}}>
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,padding:"14px 15px",borderBottom:"1px solid rgba(255,255,255,.08)"}}>
                      <div><div style={{fontSize:11,fontWeight:950,color:"#55eaff"}}>AWENA · COMPARAISON</div><div style={{fontSize:16,fontWeight:950,marginTop:2}}>Détails des différences</div></div>
                      <button type="button" onClick={()=>setShowConflictDetails(false)} aria-label="Fermer" style={{cursor:"pointer",width:36,height:36,borderRadius:12,border:"1px solid rgba(255,255,255,.18)",background:"rgba(255,255,255,.06)",color:"#fff",fontSize:20}}>×</button>
                    </div>
                    <div style={{overflowY:"auto",overscrollBehavior:"contain",padding:14}}>
                      <div style={{overflow:"hidden",borderRadius:15,border:"1px solid rgba(255,255,255,.10)",background:"rgba(255,255,255,.035)"}}>
                        <div style={{display:"grid",gridTemplateColumns:"1.25fr .9fr .9fr",gap:6,padding:"9px 10px",background:"rgba(255,255,255,.045)",fontSize:10,fontWeight:950,color:"#9fb8c1",textTransform:"uppercase"}}><span>Donnée</span><span style={{textAlign:"center"}}>Cet appareil</span><span style={{textAlign:"center",color:"#64eaff"}}>Sauvegarde</span></div>
                        {rows.map(([label,l,r]) => { const delta=r-l; return <div key={label} style={{display:"grid",gridTemplateColumns:"1.25fr .9fr .9fr",gap:6,padding:"9px 10px",borderTop:"1px solid rgba(255,255,255,.06)",alignItems:"center",fontSize:12}}><span style={{fontWeight:850}}>{label}</span><span style={{textAlign:"center",fontWeight:900}}>{l}</span><span style={{textAlign:"center",fontWeight:950,color:delta===0?"#d8e7eb":delta>0?"#7dff9b":"#ffbf78"}}>{r}{delta!==0&&<small style={{marginLeft:5,fontWeight:950}}>({delta>0?`+${delta}`:delta})</small>}</span></div>; })}
                      </div>
                      <div style={{marginTop:10,padding:"11px 12px",borderRadius:13,background:changed.length?"rgba(255,184,77,.08)":"rgba(94,255,147,.07)",border:`1px solid ${changed.length?"rgba(255,184,77,.25)":"rgba(94,255,147,.22)"}`,fontSize:11,lineHeight:1.45,color:changed.length?"#ffe1b0":"#baffce"}}>{changed.length ? <><b>Lecture :</b> une valeur négative signifie que la sauvegarde contient moins d’éléments que cet appareil dans cette catégorie.</> : <><b>Mêmes quantités détectées.</b> Aucun écart de quantité n’a été trouvé.</>}</div>
                      {Array.isArray(conflict.details) && conflict.details.length > 0 && <div style={{marginTop:10,padding:"11px 12px",borderRadius:13,background:"rgba(255,255,255,.035)",border:"1px solid rgba(255,255,255,.10)",fontSize:11,lineHeight:1.45}}><div style={{fontWeight:950,color:"#55eaff",marginBottom:7}}>DIFFÉRENCES RÉELLES DÉTECTÉES</div>{conflict.details.map((group:any)=><div key={group.key} style={{marginTop:7,paddingTop:7,borderTop:"1px solid rgba(255,255,255,.06)"}}><b>{group.label}</b> · {Number(group.common||0)} identique(s){Array.isArray(group.onlyLocal)&&group.onlyLocal.length>0&&<div style={{color:"#ffcf8b",marginTop:3}}>Seulement sur cet appareil ({group.onlyLocal.length}) : {group.onlyLocal.slice(0,6).join(" · ")}{group.onlyLocal.length>6?` · +${group.onlyLocal.length-6} autres`:""}</div>}{Array.isArray(group.onlyRemote)&&group.onlyRemote.length>0&&<div style={{color:"#8dffad",marginTop:3}}>Seulement dans la sauvegarde ({group.onlyRemote.length}) : {group.onlyRemote.slice(0,6).join(" · ")}{group.onlyRemote.length>6?` · +${group.onlyRemote.length-6} autres`:""}</div>}</div>)}</div>}
                    </div>
                    <div style={{padding:"11px 14px",borderTop:"1px solid rgba(255,255,255,.08)"}}><button type="button" onClick={()=>setShowConflictDetails(false)} style={{width:"100%",cursor:"pointer",padding:"11px",borderRadius:12,border:"1px solid rgba(85,234,255,.45)",background:"rgba(85,234,255,.10)",color:"#dffcff",fontWeight:950}}>REVENIR AU CHOIX</button></div>
                  </div>
                </div>
              )}
            </>;
          })()}

          {decisionError && <div style={{marginTop:10,padding:"9px 11px",borderRadius:11,background:"rgba(255,87,87,.10)",border:"1px solid rgba(255,100,100,.30)",fontSize:12,color:"#ffc1c1"}}>{decisionError}</div>}

          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginTop:16}}>
            <button type="button" disabled={busy} onClick={(e)=>{e.preventDefault();e.stopPropagation();void decide("local");}} style={{cursor:busy?"wait":"pointer",pointerEvents:"auto",padding:"13px 10px",borderRadius:13,border:"1px solid rgba(255,255,255,.18)",background:"rgba(255,255,255,.06)",color:"#eaf7fb",fontWeight:900}}>NON, GARDER ICI</button>
            <button type="button" disabled={busy} onClick={(e)=>{e.preventDefault();e.stopPropagation();void decide("remote");}} style={{cursor:busy?"wait":"pointer",pointerEvents:"auto",padding:"13px 10px",borderRadius:13,border:"1px solid rgba(55,235,255,.72)",background:"linear-gradient(90deg,rgba(35,222,255,.25),rgba(111,255,120,.22))",color:"#efffff",fontWeight:950}}>{busy?"SYNCHRONISATION…":"OUI, SYNCHRONISER"}</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: "fixed", zIndex: 2147482000, top: 8, left: "50%", transform: "translateX(-50%)", width: "min(92vw, 560px)", padding: "9px 12px", borderRadius: 14, background: "rgba(5,14,28,.94)", border: `1px solid ${failed ? "rgba(255,90,90,.75)" : "rgba(35,230,255,.72)"}`, boxShadow: "0 8px 30px rgba(0,0,0,.42)", color: "#eaffff", pointerEvents: "none" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 11, fontWeight: 900 }}><span>{failed ? String(sync.message || "Synchronisation interrompue") : String(sync.message || "Synchronisation du compte…")}</span><span>{pct}%</span></div>
      <div style={{ height: 4, marginTop: 6, borderRadius: 999, overflow: "hidden", background: "rgba(255,255,255,.14)" }}><div style={{ width: `${pct}%`, height: "100%", borderRadius: 999, background: failed ? "#ff5a5a" : "linear-gradient(90deg,#20dfff,#8cff66)", transition:"width .18s ease" }} /></div>
    </div>
  );
}

function AppGate({ go, tab, children }: { go: (t: any, p?: any) => void; tab: any; children: React.ReactNode }) {
  const { status, ready } = useAuthOnline();
  const samsungTvNativeApp = isSamsungTvNativeAppMode();
  const [offline, setOffline] = React.useState(() => isRuntimeOffline());

  React.useEffect(() => subscribeConnectivity((state) => {
    setOffline(state.connectivity === "offline");
  }), []);

  const isPublicLanding = tab === "public_landing" || tab === "organization_public_shop";

  const isAuthFlow =
    tab === "auth_reset" ||
    tab === "auth_callback" ||
    tab === "auth_forgot" ||
    tab === "auth_start" ||
    tab === "account_start" ||
    tab === "auth_v7_login" ||
    tab === "auth_v7_signup";

  const isStandaloneCompanion = tab === "x01_device_camera" || tab === "closest_center_device_camera";
  const onlineOnly = isOnlineOnlyTab(tab);

  // LOCAL FIRST : aucune route locale n'est plus redirigée vers l'auth.
  // Une session Supabase peut continuer à se restaurer en arrière-plan sans
  // bloquer jeux, historique, stats, profils locaux ou réglages.
  React.useEffect(() => {
    if (isPublicLanding || samsungTvNativeApp || isAuthFlow || isStandaloneCompanion || !onlineOnly) return;
    if (offline || !ready || status === "signed_in") return;
    go("account_start");
  }, [ready, status, go, isPublicLanding, samsungTvNativeApp, isAuthFlow, isStandaloneCompanion, onlineOnly, offline]);

  // Important: keep every hook above this return. Navigating Settings -> #/welcome
  // must not change the number/order of hooks rendered by AppGate (React error #300).
  if (isPublicLanding || tab === "kids") return <>{children}</>;

  if (samsungTvNativeApp || isAuthFlow || isStandaloneCompanion) {
    return <>{children}</>;
  }

  if (!onlineOnly) {
    return <>
      {!offline && status === "signed_in" ? <AccountSyncBanner /> : null}
      {children}
    </>;
  }

  if (offline) {
    return (
      <div className="container" style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 28, textAlign: "center" }}>
        <div style={{ width: "min(92vw, 460px)", padding: 22, borderRadius: 22, border: "1px solid rgba(255,198,58,.26)", background: "rgba(7,10,14,.94)", boxShadow: "0 18px 55px rgba(0,0,0,.52)" }}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>📴</div>
          <div style={{ fontWeight: 950, fontSize: 19 }}>Mode local hors ligne</div>
          <div style={{ marginTop: 8, opacity: 0.78, fontSize: 13, lineHeight: 1.45 }}>
            Cette fonction utilise le service Online. Tes jeux, profils locaux, historique, statistiques et entraînements restent disponibles sans connexion.
          </div>
          <button
            type="button"
            onClick={() => go("gameSelect")}
            style={{ marginTop: 16, width: "100%", borderRadius: 999, padding: "12px 14px", border: "none", fontWeight: 950, background: "linear-gradient(180deg,#ffc63a,#ffb300)", color: "#1b1508", cursor: "pointer" }}
          >
            RETOUR AU MODE LOCAL
          </button>
        </div>
      </div>
    );
  }

  if (!ready || status === "checking") {
    return (
      <div className="container" style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 40, textAlign: "center" }}>
        <div>
          <div style={{ fontWeight: 950, fontSize: 18 }}>Vérification du compte Online…</div>
          <div style={{ marginTop: 7, opacity: 0.72, fontSize: 12 }}>Le mode local reste disponible pendant cette vérification.</div>
          <button type="button" onClick={() => go("gameSelect")} style={{ marginTop: 14, borderRadius: 999, padding: "10px 13px", border: "1px solid rgba(255,198,58,.35)", background: "rgba(255,198,58,.08)", color: "#ffe29a", fontWeight: 900, cursor: "pointer" }}>MODE LOCAL</button>
        </div>
      </div>
    );
  }

  if (status !== "signed_in") {
    return (
      <div className="container" style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 40, textAlign: "center" }}>
        <div>
          <div style={{ fontWeight: 950, fontSize: 18 }}>Connexion requise pour cette fonction</div>
          <div style={{ marginTop: 7, opacity: 0.72, fontSize: 12 }}>Le compte n’est jamais obligatoire pour jouer en local.</div>
          <button type="button" onClick={() => go("gameSelect")} style={{ marginTop: 14, borderRadius: 999, padding: "10px 13px", border: "1px solid rgba(255,198,58,.35)", background: "rgba(255,198,58,.08)", color: "#ffe29a", fontWeight: 900, cursor: "pointer" }}>MODE LOCAL</button>
        </div>
      </div>
    );
  }

  return <>
    <AccountSyncBanner />
    {children}
  </>;
}

/* ---------- ROOT PROVIDERS ---------- */

// =====================================================
function KillerPlayRoute({
  store,
  go,
  routeParams,
  onFinish,
}: {
  store: any;
  go: (name: any, params?: any) => void;
  routeParams: any;
  onFinish: (m: any) => void;
}) {
  const directCfg = routeParams?.config || null;
  const resumeId = routeParams?.resumeId ? String(routeParams.resumeId) : (directCfg?.resumeId ? String(directCfg.resumeId) : null);
  const [loading, setLoading] = React.useState<boolean>(!directCfg && !!resumeId);
  const [cfg, setCfg] = React.useState<any | null>(directCfg || null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    if (directCfg) {
      setCfg(directCfg);
      setLoading(false);
      setError(null);
      return;
    }
    if (!resumeId) {
      setCfg(null);
      setLoading(false);
      setError("Configuration KILLER manquante.");
      return;
    }
    (async () => {
      try {
        setLoading(true);
        const rec: any = await History.get(resumeId);
        const payload: any = rec?.payload || null;
        const state: any = payload?.state || rec?.resume?.state || null;
        const savedResumeCfg: any =
          payload?.resumeConfig ||
          payload?.meta?.resumeConfig ||
          payload?.state?.resumeConfig ||
          rec?.resume?.resumeConfig ||
          rec?.resume?.meta?.resumeConfig ||
          rec?.resume?.state?.resumeConfig ||
          rec?.meta?.resumeConfig ||
          rec?.resumeConfig ||
          null;

        let nextCfg: any =
          payload?.config ||
          rec?.resume?.config ||
          rec?.config ||
          savedResumeCfg ||
          null;

        if (!nextCfg && state && Array.isArray(state.players) && state.players.length > 0) {
          nextCfg = {
            id: `killer-resume-${resumeId}`,
            mode: "killer",
            createdAt: rec?.createdAt || Date.now(),
            variantId: savedResumeCfg?.variantId || payload?.variantId || payload?.summary?.variantId || rec?.summary?.variantId || undefined,
            gameId: savedResumeCfg?.gameId || payload?.gameId || payload?.summary?.gameId || rec?.summary?.gameId || undefined,
            progressiveTarget: Number(savedResumeCfg?.progressiveTarget || payload?.progressiveTarget || payload?.summary?.progressiveTarget || rec?.summary?.progressiveTarget || 5) || 5,
            lives: Number(payload?.summary?.livesStart ?? rec?.summary?.livesStart ?? state.players?.[0]?.lives ?? 3),
            becomeRule: savedResumeCfg?.becomeRule || payload?.summary?.becomeRule || rec?.summary?.becomeRule || "single",
            damageRule: savedResumeCfg?.damageRule || payload?.summary?.damageRule || rec?.summary?.damageRule || "multiplier",
            numberAssignMode: savedResumeCfg?.numberAssignMode || "throw",
            randomStartOrder: !!savedResumeCfg?.randomStartOrder,
            selfHitWhileKiller: savedResumeCfg?.selfHitWhileKiller ?? true,
            selfHitUsesMultiplier: savedResumeCfg?.selfHitUsesMultiplier ?? true,
            lifeSteal: !!savedResumeCfg?.lifeSteal,
            blindKiller: !!savedResumeCfg?.blindKiller,
            bullSplash: !!savedResumeCfg?.bullSplash,
            bullHeal: !!savedResumeCfg?.bullHeal,
            shieldOnDBull: !!savedResumeCfg?.shieldOnDBull,
            shieldTurns: Number(savedResumeCfg?.shieldTurns || 1) || 1,
            selectBonusShield: !!savedResumeCfg?.selectBonusShield,
            missAutoHit: !!savedResumeCfg?.missAutoHit,
            resurrectionMode: savedResumeCfg?.resurrectionMode || "off",
            resurrectionLives: Number(savedResumeCfg?.resurrectionLives || 1) || 1,
            players: (state.players || []).map((p: any) => ({
              id: p.id,
              name: p.name,
              avatarDataUrl: p.avatarDataUrl ?? null,
              isBot: !!p.isBot,
              botLevel: p.botLevel ?? "",
              number: Number(p.number || 0) || 0,
            })),
          };
        }

        if (!nextCfg) {
          throw new Error("killer-config-missing");
        }

        nextCfg = {
          ...nextCfg,
          resumeId,
          __resumeState: state || null,
        };

        if (!cancelled) {
          setCfg(nextCfg);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setCfg(null);
          setError("Cette partie KILLER a été sauvegardée sans configuration exploitable. Impossible de reprendre.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [directCfg, resumeId]);

  if (loading) {
    return <div style={{ padding: 16 }}>Chargement de la partie KILLER…</div>;
  }

  if (!cfg) {
    return (
      <div style={{ padding: 16 }}>
        <button onClick={() => go("killer_config")}>← Retour</button>
        <p>{error || "Configuration KILLER manquante."}</p>
      </div>
    );
  }

  return <KillerPlay store={store} go={go} config={cfg} onFinish={onFinish} />;
}

// X01 V3 — Route de reprise depuis Historique
// - Autorise /x01_play_v3 même si x01ConfigV3 absent
// - Charge History.get(resumeId) => payload.config + payload.darts
// - Passe resume à X01PlayV3 pour replay et reprise des scores
// =====================================================
function X01PlayV3Route({
  x01ConfigV3,
  setX01ConfigV3,
  go,
  routeParams,
}: {
  x01ConfigV3: any;
  setX01ConfigV3: (cfg: any) => void;
  go: (name: any, params?: any) => void;
  routeParams: any;
}) {
  const resumeId = routeParams?.resumeId ? String(routeParams.resumeId) : null;
  const [loading, setLoading] = React.useState<boolean>(!!resumeId);
  const [resume, setResume] = React.useState<any | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    if (!resumeId) return;

    (async () => {
      try {
        setLoading(true);
        setError(null);

        const [loadedRec, criticalCheckpoint] = await Promise.all([
          History.get(resumeId).catch(() => null),
          getX01CriticalCheckpoint(resumeId).catch(() => null),
        ]);
        const routeRec: any = routeParams?.rec && typeof routeParams.rec === "object" ? routeParams.rec : null;
        const rec: any = loadedRec || routeRec;
        if (cancelled) return;

        // ✅ Si payload est encore une string (b64 JSON), on préfère la version décodée.
        let payload =
          (typeof rec?.payload === "string" ? rec?.payloadDecoded : rec?.payload) ??
          rec?.payloadDecoded ??
          routeParams?.payload ??
          rec?.data ??
          null;

        // V3 FIX : certains records compactés ont le payload complet dans rec.resume.
        // On le fusionne avant de tester config/darts pour éviter les faux "ancienne version".
        if (rec?.resume && typeof rec.resume === "object") {
          const needsResume =
            !payload ||
            typeof payload !== "object" ||
            (payload?.config == null && rec.resume?.config != null) ||
            (!Array.isArray(payload?.darts) && Array.isArray(rec.resume?.darts));
          if (needsResume) {
            payload = {
              ...(payload && typeof payload === "object" ? payload : {}),
              ...(rec.resume?.config ? { config: rec.resume.config } : {}),
              ...(rec.resume?.state ? { state: rec.resume.state } : {}),
              ...(Array.isArray(rec.resume?.darts) ? { darts: rec.resume.darts } : {}),
            };
          }
        }

        // ✅ config
        let cfg =
          payload?.config ??
          payload?.cfg ??
          payload?.x01ConfigV3 ??
          payload?.x01Config ??
          null;

        // V4 FIX : dernier filet de sécurité pour les records X01 dont le détail
        // compressé a été perdu mais dont le header contient encore game + players.
        // Cela évite le faux message "configuration absente" et permet au moins
        // d'ouvrir la partie avec les paramètres essentiels.
        if (!cfg && rec?.kind === "x01" && Array.isArray(rec?.players) && rec.players.length > 0) {
          const g: any = rec?.game || {};
          const startScore = Number(g?.startScore ?? payload?.startScore ?? payload?.game?.startScore ?? 301);
          cfg = {
            ...(g && typeof g === "object" ? g : {}),
            mode: "x01",
            startScore: Number.isFinite(startScore) && startScore > 0 ? startScore : 301,
            players: rec.players,
          };
        }

        // ✅ darts replay + exact saved cursor when present (including an empty new leg).
        let diagnostics = payload?.x01Diagnostics ?? rec?.resume?.livePayload?.x01Diagnostics;
        let darts =
          payload?.darts ??
          payload?.replayDarts ??
          payload?.inputs ??
          payload?.throws ??
          null;

        // Crash recovery V66: the dedicated checkpoint contains the complete raw
        // dart log and is written independently of the heavy History pipeline.
        // Prefer it when it is at least as recent as the history header, including
        // the important UNDO case where the newest valid log can be shorter.
        try {
          const criticalUpdatedAt = Number((criticalCheckpoint as any)?.updatedAt || 0);
          const historyUpdatedAt = Number(rec?.updatedAt || rec?.createdAt || 0);
          if (
            criticalCheckpoint &&
            Array.isArray((criticalCheckpoint as any)?.darts) &&
            criticalUpdatedAt >= historyUpdatedAt &&
            criticalUpdatedAt > Number(rec?.__mssLiveImportedAt || 0)
          ) {
            darts = (criticalCheckpoint as any).darts.slice();
            diagnostics = criticalCheckpoint.x01Diagnostics;
            if ((criticalCheckpoint as any)?.config) cfg = (criticalCheckpoint as any).config;
          }
        } catch {}

        if (!Array.isArray(darts) && cfg) {
          darts = [];
        }

        if (!cfg) {
          setError(
            "Cette partie a été sauvegardée avec une ancienne version (configuration absente). Impossible de reprendre."
          );
          setResume(null);
          setLoading(false);
          return;
        }

        if (!Array.isArray(darts)) {
          setError(
            "Cette partie a été sauvegardée avec une ancienne version (données de lancers absentes). Impossible de reprendre."
          );
          setResume(null);
          setLoading(false);
          return;
        }

        // Injecte la config dans l'état App (utile pour cohérence globale)
        setX01ConfigV3(cfg);

        setResume({
          resumeId,
          config: cfg,
          darts,
          x01Diagnostics: diagnostics,
        });

        setLoading(false);
      } catch (e) {
        console.warn("[X01PlayV3Route] resume load failed", e);
        if (cancelled) return;
        setError("Impossible de charger cette partie. (Erreur lecture historique)");
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [resumeId]);

  // Mode "nouvelle partie" (via config page ou lobby ONLINE)
  if (!resumeId) {
    const routeConfig =
      routeParams?.x01ConfigV3 ??
      routeParams?.config ??
      routeParams?.initialState?.x01ConfigV3 ??
      routeParams?.initialState?.config ??
      null;
    const replaySameSessionConfig = (() => {
      if (typeof window === "undefined") return null;
      try {
        const raw = window.sessionStorage.getItem("dc_x01v3_replay_same_config");
        if (!raw) return null;
        window.sessionStorage.removeItem("dc_x01v3_replay_same_config");
        return JSON.parse(raw);
      } catch {
        return null;
      }
    })();
    const cfgToStart = x01ConfigV3 || routeConfig || replaySameSessionConfig;
    const isOnline = !!routeParams?.online || !!routeParams?.lobbyCode;

    if (!cfgToStart) {
      return (
        <div style={{ padding: 16 }}>
          <button onClick={() => go(isOnline ? "x01_online_setup" : "x01_config_v3", routeParams)}>← Retour</button>
          <p>Configuration X01 V3 manquante.</p>
        </div>
      );
    }

    const freshToken = routeParams?.fresh ?? Date.now();
    const routeLobbyCode = String(
      routeParams?.lobbyCode ||
      routeParams?.lobby_code ||
      routeConfig?.lobbyCode ||
      routeConfig?.lobby_code ||
      cfgToStart?.lobbyCode ||
      cfgToStart?.lobby_code ||
      ""
    ).trim().toUpperCase();
    const onlineSession = isOnline ? (onlineApi as any)?.loadAuthFromLS?.() : null;
    // ONLINE STRICT: l'identité locale doit venir UNIQUEMENT de la session du compte connecté
    // sur CET appareil. Ne jamais reprendre onlineUserId depuis routeParams/config : ces valeurs
    // peuvent contenir l'id de l'hôte ou du joueur actif et donnent alors le keypad au mauvais appareil.
    const onlineSessionUserId = String(
      onlineSession?.user?.id ||
      onlineSession?.userId ||
      onlineSession?.profile?.userId ||
      onlineSession?.profile?.user_id ||
      ""
    ).trim();
    const key = isOnline
      ? `x01v3-online-${String(routeLobbyCode || "room")}-${freshToken}`
      : `x01v3-${freshToken}`;

    return (
      <X01PlayV3
        key={key}
        config={{ ...(cfgToStart || {}), ...(isOnline ? { online: true, onlineMode: "x01", lobbyCode: routeLobbyCode || cfgToStart?.lobbyCode, onlineUserId: onlineSessionUserId || null } : {}) }}
        online={isOnline}
        lobbyCode={routeLobbyCode || null}
        onlineUserId={onlineSessionUserId || null}
        onExit={() => {
          if (isOnline) {
            setX01ConfigV3(null);
            go("online", { lobbyCode: routeLobbyCode, resumeOnline: true });
            return;
          }
          go("x01_config_v3");
        }}
        onFinishExit={() => {
          if ((cfgToStart as any)?.quickParty === true || String((cfgToStart as any)?.partyMode || "") === "quick") {
            try { sessionStorage.setItem("mss:history:open-quick", "1"); } catch {}
          }
          go("statsHub", { tab: "history" });
        }}
        onReplaySameConfig={() => {
          setX01ConfigV3(cfgToStart);
          go("x01_play_v3", { ...(routeParams || {}), resumeId: undefined, fresh: Date.now(), replaySame: true });
        }}
        onReplayNewConfig={() => go(isOnline ? "x01setup" : "x01_config_v3", (cfgToStart as any)?.quickParty ? { launchMode: "quick" } : { launchMode: "arcade" })}
        onShowSummary={(matchId: string, _state, rec) =>
          go("x01_end", { matchId, rec, showEnd: true, online: isOnline, lobbyCode: routeLobbyCode || routeParams?.lobbyCode })
        }
      />
    );
  }

  // Mode reprise
  if (loading) {
    return (
      <div style={{ padding: 16 }}>
        <button onClick={() => go("history")}>← Retour</button>
        <p>Chargement de la partie…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: 16 }}>
        <button onClick={() => go("history")}>← Retour</button>
        <p>{error}</p>
      </div>
    );
  }

  const cfgToUse = x01ConfigV3 || (resume as any)?.config;
  if (!cfgToUse) {
    return (
      <div style={{ padding: 16 }}>
        <button onClick={() => go("history")}>← Retour</button>
        <p>Configuration X01 V3 manquante.</p>
      </div>
    );
  }

  const key = `x01v3-resume-${resumeId}-${routeParams?.fresh ?? "0"}`;

  return (
    <X01PlayV3
      key={key}
      config={cfgToUse}
      resume={resume}
      onExit={() => {
        if ((cfgToUse as any)?.quickParty === true || String((cfgToUse as any)?.partyMode || "") === "quick") { try { sessionStorage.setItem("mss:history:open-quick", "1"); } catch {} }
        go("statsHub", { tab: "history" });
      }}
      onFinishExit={() => {
        if ((cfgToUse as any)?.quickParty === true || String((cfgToUse as any)?.partyMode || "") === "quick") { try { sessionStorage.setItem("mss:history:open-quick", "1"); } catch {} }
        go("statsHub", { tab: "history" });
      }}
      onReplaySameConfig={() => {
        setX01ConfigV3(cfgToUse);
        go("x01_play_v3", { fresh: Date.now(), replaySame: true });
      }}
      onReplayNewConfig={() => go("x01_config_v3", (cfgToUse as any)?.quickParty ? { launchMode: "quick" } : { launchMode: "arcade" })}
      onShowSummary={(matchId: string, _state, rec) =>
        go("x01_end", { matchId, rec, showEnd: true })
      }
    />
  );
}



function buildStorePersistSignatureForPerf(store: any): string {
  try {
    const pickProfile = (p: any) => [p?.id || '', p?.name || p?.displayName || p?.nickname || '', p?.country || p?.countryCode || '', p?.avatarUrl || p?.avatarAssetId || p?.avatarHash || '', p?.updatedAt || p?.updated_at || p?.modifiedAt || '', p?.collectibleCards?.updatedAt || ''].join('~');
    const pickBot = (b: any) => [b?.id || '', b?.name || b?.displayName || b?.nickname || '', b?.level || b?.difficulty || '', b?.avatarUrl || b?.avatarAssetId || b?.avatarHash || '', b?.updatedAt || b?.updated_at || b?.modifiedAt || ''].join('~');
    const pickDartSet = (d: any) => [d?.id || '', d?.name || d?.label || '', d?.updatedAt || d?.updated_at || d?.modifiedAt || ''].join('~');
    return JSON.stringify({
      activeProfileId: store?.activeProfileId || null,
      appLang: store?.appLang || store?.language || store?.lang || null,
      appTheme: store?.appTheme || store?.theme || null,
      lightMode: store?.lightMode ?? store?.settings?.lightMode ?? null,
      profiles: Array.isArray(store?.profiles) ? store.profiles.map(pickProfile).join('|') : '',
      bots: Array.isArray(store?.bots) ? store.bots.map(pickBot).join('|') : '',
      dartSets: Array.isArray(store?.dartSets) ? store.dartSets.map(pickDartSet).join('|') : '',
      preferences: store?.preferences || null,
      playerPreferences: store?.playerPreferences || null,
      settings: store?.settings || null,
    });
  } catch { return String(Date.now()); }
}
export default function AppRoot() {
  return (
    <ThemeProvider>
      <DevModeProvider>
        <LangProvider>
          <StoreProvider>
            <AudioProvider>
              <AuthOnlineProvider>
                <SportProvider>
                  <AwenaProvider>
                    {/* ✅ player audio global persistant (rien à voir avec SFX UI) */}
                    <audio id="dc-splash-audio" src={SplashJingle} preload="auto" style={{ display: "none" }} />
                    <App />
                  </AwenaProvider>
                </SportProvider>
              </AuthOnlineProvider>
            </AudioProvider>
          </StoreProvider>
        </LangProvider>
      </DevModeProvider>
    </ThemeProvider>
  );
}
