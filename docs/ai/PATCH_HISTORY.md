# Historique des patchs AI Bridge
2026-12-23 — P1 : ajout des instructions et du référentiel documentaire. Aucun fichier applicatif modifié. Vérifications structurelles du ZIP uniquement. Intégration par le propriétaire à confirmer.
Pour chaque livraison suivante : date, ID, référence, fichiers, tests et résultats, risques, statut d'intégration.

2026-12-23 — X01 CROWD RECAP P2 — base exacte Darts-Counter-V7(18).zip, rc20, branche locale mss/x01-stadium-recap-p2 (sans commit/push). Ajout X01TransitionRecap.tsx/.css, x01CrowdCelebration.ts, test ciblé ; modification x01LegOverlayV3.tsx et X01PlayV3.tsx. Aucun changement de moteur ni MP3. Tests ciblés audio + reconstruction de set passés ; typecheck et test:x01-pro bloqués par TypeScript non installé. Intégration utilisateur non vérifiée.

2026-12-23 — X01 CROWD RECAP P3 — base Darts-Counter-V7(18).zip rc20 + P2, branche locale mss/x01-stadium-recap-p3. ZIP cumulatif P2+P3 : X01TransitionRecap.tsx/.css, x01CrowdCelebration.ts, x01LegOverlayV3.tsx, X01PlayV3.tsx, X01Play.tsx, tests P2/P3 et docs de relais. Aucune suppression. Gains audio 0,70 / 0,95 ; tests Node P2/P3 OK. Typecheck bloqué (TypeScript absent), vérification responsive navigateur bloquée (Chromium inexécutable), écoute réelle non vérifiée. Aucune modification du MP3 ni du moteur.

2026-12-24 — X01 CROWD REACTIONS P5 — V20 + P4, branche locale mss/x01-crowd-nine-darter-p5. ZIP cumulatif ; modification X01PlayV3.tsx et x01CrowdReactions.ts, ajout test P5 et notes ; trois MP3 P4 repris à l'identique. Test ciblé Node 24 : OK (236 routes et cas d'échec). Compilation complète et écoute applicative non effectuées. Aucune suppression ni modification du moteur.

- P6 X01 EXPLOITS V22 — base ZIP Darts-Counter-V7(22), patch différentiel, aucune suppression. Détection centrale x01Achievements.ts, X01AchievementCards, X01PlayV3, X01TransitionRecap, X01End, HistoryPage + CSS compact, Profiles, StatsHub, deux StatsCenterPlayersPage, normalizeX01HistoryRecord, test ciblé et docs. P5 audio intact. Validation Node OK, typecheck non réalisable faute de dépendances, aucun déploiement.

- P7 X01 STADIUM EXPLOITS V22 — cumulatif P6+P7 depuis Darts-Counter-V7(22).zip. Ajouts : 10 WebP, 12 MP3, X01AmbienceToggle, useX01Ambience, x01Ambience, test P7. Modifications : X01AchievementCards TSX/CSS, X01PlayV3, X01ConfigV3, X01QuickConfig, X01Setup, App, types x01v3, docs. Aucun fichier supprimé, aucun changement des sons précédents. Tests ciblés OK ; compilation globale non vérifiée faute de TypeScript installé ; pas de déploiement.

- P8 X01 STADIUM STICKERS V22 : cumulatif P7, 10 WebP remplacés, X01AchievementCards TSX/CSS modifiés, test transparence P8 ajouté, documentation mise à jour. Aucun autre fichier de P7 modifié. Visuels 800 × 450, véritable alpha. Tests P8/P7/P6/P5 OK ; application complète non compilée/testée.

- P9 X01 STADIUM HIGH SCORES V22 : cumulatif P8, table des scores réalisables, détection et archive enrichies, 16 WebP transparents supplémentaires, ajout test P9 et actualisation de l'attendu P6 pour 150 ordinaire. Tous les sons précédents et les 10 stickers P8 sont inchangés. Aucun fichier supprimé. Tests ciblés P9/P8/P7/P6/P5 OK ; typecheck indisponible faute de dépendances.

- 2026-12-25 — MSS MUSIC P45 V7(2) : modification AwenaSpeechRecognition.ts, AwenaOverlay.tsx, AwenaVoiceCommands.ts, NavigationBackgroundMusic.tsx, awenaAudioFocus.ts, AwenaSpeechRecognitionPlugin.java et music-hmr-guard.ts ; ajout musicVoiceActivity.ts, test-android-audio-stability-p45.mjs et audit, mise à jour des trois documents de suivi. Aucune suppression, aucun asset changé. Six tests ciblés OK ; test physique et build natif à faire, typecheck bloqué (dépendances absentes). 

- 2026-12-25 — X01 STADIUM P23 SWEET CAROLINE V7(3) : modification exclusive du MP3 Sweet Caroline, x01Ambience.ts, test-x01-ambience-p7.mjs et documents de suivi. Aucun autre média, gain ou règle modifié. Mesures FFmpeg et test Node 24 OK ; compilation et écoute sur appareil non réalisées.

## AWENA – 5 guides validés (27/12/2026)
Base exacte : Darts-Counter-V7(1).zip fourni. Réintégration checklist, import groupé local transactionnel, priorité aux éditions validées ; 5 PDF inchangés, pack privé séparé. Tests import simulé, checklist, catalogue et liens PASS ; compilation complète bloquée par dépendances absentes. Pas de publication ni déploiement. Voir [AWENA_GUIDES_VALIDES.md](AWENA_GUIDES_VALIDES.md).

## Rebase AWENA — 5 guides validés (27/12/2026)
Référence : Darts-Counter-V7(3).zip, SHA-256 c9e039f46e22201ebf6e8d8167998dc89bf8a8eaa5d41c3dc2043f6dcddf5904. Les 4 documents de la précédente intervention étaient présents, mais les 17 fichiers de code/tests étaient absents ou identiques à leur base antérieure. Réapplication sans conflit. AcademyMssEdition, AcademyTarget, AcademyVisualNotes et academyMssEdition.css de la référence conservés sans modification. Pack privé des 52 pages inchangé. Tests ciblés sur cette référence : import du lot réel (IndexedDB simulé, adaptateur ZIP Node), checklist, catalogue/liens, Worker distant : PASS. Typecheck bloqué par dépendances TypeScript absentes ; build/appareil non vérifiés. Aucun déploiement.

- MSS_BOWLING_AXETHROWING_P1_P2 — base Darts-Counter-V7(2)(1).zip ; patch différentiel, aucune suppression, aucun chevauchement B15C8. Deux logos et huit tickers WebP, catalogue + routes + menus, test ciblé et documentation. P3/P4/P5/P6 restent à développer.

- MSS_BOWLING_P3_ENGINE — incrémental après MSS_BOWLING_AXETHROWING_P1_P2 ; nouveau moteur pur et tests, documentation. Aucun fichier supprimé, aucun fichier de monétisation/médias/UI modifié. Contrat P1/P2 préservé ; build/typecheck incomplets faute de dépendances.

## 2026-12-28 — MSS BOWLING P4.2 TEAMS
Référence Darts-Counter-V7(6).zip (SHA-256 a1ecae74d59d24667590a8b34d41585c38930c9c63ce545f245ee4c4e50bb83c), réconciliation P1/P2, P3, P4 EXPRESS et P4 HOTFIX NAVIGATION. Copie isolée sans push/déploiement. ZIP différentiel depuis V7(6), chemins complets. PlayerPagedSelector, TeamPagedSelector et ProfileAvatar existants réutilisés ; solo/duel/multi/équipes 2 à 4 joueurs par équipe, composition, brassage, ordre intercalé, scores cumulés, sauvegarde locale compatible P4. Moteur P3 et monétisation inchangés. Tests P3, P4.2, P1/P2, monétisation et syntaxe : PASS ; navigation-performance : échec préexistant traduction FR ; typecheck/Vite bloqués par dépendances absentes. Test applicatif sur appareil, historique global et synchronisation à venir. Voir docs/MSS_BOWLING_P4_2_TEAMS.md.

## 2026-12-28 — BOWLING P4.3 DARTS UI
Patch incrémental après P4.2 TEAMS. Réutilisation des cartes Games/Favoris, Training, StatsShell et Competitions; GameModeEntryChoice et configurateur natif MSS. Navigation spécifique au sport, retour vers l'origine, moteur et sauvegarde Bowling inchangés, Axe Throwing menus seulement. Tests Bowling/Teams/Catalog/UI statique et monétisation PASS; typecheck/build impossibles sans dépendances, échec navigation FR préexistant. Voir docs/MSS_BOWLING_P4_3_DARTS_UI.md.

## 2026-12-28 — BOWLING P5 PLAY/HISTORY/STATS
Base Darts-Counter-V7(12).zip SHA-256 3b6786e022fbf60431e7bdda886ad8ae3178d0ea18d7c8114ca0cb67d06d1af7. UI GameplayLayout partagé X01PlayV3, ten-pin distinct de Bowling Darts, sauvegarde canonique par ID, reprise, rapport 10 frames, cumul équipe, stats par profil et codec compact, sortie par le pipeline de fin existant. Tests P1/P2, P3, P4.2, P4.3, P5 et monétisation PASS; navigation FR en échec préexistant confirmé; typecheck/build bloqués faute de dépendances, navigateur et IndexedDB réel non testés. Voir docs/MSS_BOWLING_P5_PLAY_HISTORY_STATS.md. Aucun déploiement.

## 2026-12-28 — BOWLING P6 PREMIUM UI
Base Darts-Counter-V7(16).zip SHA-256 97cc906d556bb1f4e67b34971fe131f7560ec644bdda0ceeafd620dbdbfe1a4d. Ticker Classic FR/EN 1200×230, médaillon circulaire, keypad palette MSS, trois actions pleine largeur, outils/panneaux live STATS CLASSEMENT TABLEAUX LOGS, rangs et notation moteur; réutilisation GameplayLayout, RulesModal, ProfileAvatar. X01 et persistance P5 inchangés. P3/P4.2/P4.3/P5/P6 et monétisation PASS; syntaxe Babel PASS; typecheck/build bloqués faute de dépendances, Chromium local manquant donc responsive réel à vérifier. Voir docs/MSS_BOWLING_P6_PREMIUM_UI.md. Aucun déploiement.

## 2026-12-28 — BOWLING P7 PREMIUM GAMEPLAY ANALYTICS
Base unique Darts-Counter-V7(19).zip SHA-256 ab6c3169b1bfd17fa45f44ffe8a06d92787be72988225f8d89523b8d364ce70a. Patch différentiel isolé, sans push/déploiement. Carte Shove compacte, résumé Killer, palette X01, tableaux/analytics/lancers groupés, checkpoints par frame et rollback du préfixe complet. Réutilisation des composants graphiques communs sans modifier le code Darts, le moteur, History V4 ou la publicité. P1/P2–P7, monétisation et syntaxe PASS ; typecheck/Vite bloqués faute de dépendances, navigation FR en échec sur chemins non modifiés, rendu H/V et IndexedDB réel non testés. Voir docs/MSS_BOWLING_P7_PREMIUM_GAMEPLAY_ANALYTICS.md.

## 2026-12-28 — BOWLING P8 PREMIUM STATS & RESULTS
Base unique Darts-Counter-V7(21).zip SHA-256 1a4fc46ef929ddea7671ae301c71a618a502159886196cc172ac7f54f8b70541. Panneaux opaques plein écran et filigrane logo existant, pagination X01, onglets BottomNavIcon, comparaison duel/multi, records médaillons, 23 métriques réelles, podium multi sans départage fictif, actions icônes et revanche checkpointée avec nouvel ID. Pas de modification moteur, checkpoint, History V4, X01 ou monétisation. Dix suites ciblées et syntaxe PASS ; typecheck/Vite bloqués par dépendances, navigation FR en échec préexistant, Chromium local manquant (test H/V statique seulement). Voir docs/MSS_BOWLING_P8_PREMIUM_STATS_RESULTS.md.

## 2026-12-28 — BOWLING P9 SPORT ISOLATION / HOME / AGENDA
Base unique Darts-Counter-V7(23).zip SHA-256 e111434329e4c0a266c3844f1251771404a4758cb5e83f3a20374ecb63ed295a. Accueil H/V compact, favoris profil Ten-pin, reprise filtrée, historique local sans inbox cloud Bowling, cartes collection Darts seules, promos contextuelles, pictos Agenda communs avec GameSelect et couleurs existantes, header statistiques centré et BackDot gauche, compétitions non activées. Moteur et checkpoints P8 préservés. P1/P2–P9, monétisation, Agenda 12/12 et 3 tests agenda live PASS; syntaxe 13 fichiers PASS; navigation FR en échec préexistant confirmé; typecheck/build et test route live bloqués par dépendances, H/V réel non vérifié. Plan P10–P15, détails et limites : docs/MSS_BOWLING_P9_SPORT_ISOLATION_HOME_AGENDA.md. Aucun déploiement.

2026-12-28 — MSS_BOWLING_P10_GAME_VARIANTS — base V25 exclusive. Moteur Bowling, équipes et historique ; configurateur, gameplay, rapport, analytics, stats, favoris et menu partagé ; raccord App/History et résolution ticker ; huit WebP, tests ciblés et docs. Aucune suppression, aucune modification des moteurs DARTS, de la monétisation ou de la charte P9.1. Tests : 10 suites Bowling OK, monétisation OK, navigation FR en échec préexistant, typecheck/Vite indisponibles. Responsive contrôlé par contrats statiques uniquement, intégration non vérifiée.

2026-12-28 — MSS_BOWLING_P11_PREMIUM_STATS_CENTER — référence exclusive Darts-Counter-V7(29)(1).zip. Ajouts BowlingStatsCenter.tsx, bowlingStatsCenter.css, bowlingStatsCenterData.ts, bowlingStatsRead.ts, test ciblé ; raccord BowlingTenpinStats.tsx et PrecisionSportPage.tsx, docs de relais. Aucun fichier supprimé ; aucun changement moteur, P8/P10, codec, Darts, ads ou Agenda. 11 suites Bowling et monétisation PASS ; P1/P2 et navigation FR en échec avant patch, TypeScript/Vite indisponibles, H/V statique uniquement. Aucun déploiement.

2026-12-29 — MSS_BOWLING_P12_AXE_P3_COMPETITIONS : base Darts-Counter-V7(2)(4).zip. Ligues et tournois individuels locaux pour Bowling et Axe, résultats réconciliés depuis History V4, mode Axe classique jouable, reprise, analytics et isolation. 11 suites Bowling + P1/P2 + P12 + test monétisation PASS ; build et H/V réel non vérifiés (dépendances absentes). Détails et limites : docs/MSS_BOWLING_P12_AXE_P3_COMPETITIONS.md. Aucun déploiement.

- 2026-12-29 — MSS_HOME_PREMIUM_P1_GLOBAL_RESPONSIVE ; base V7(5), patch différentiel, aucune suppression. Voir HANDOVER.md pour limites et validation.

- 2026-12-29 — MSS_HOME_PREMIUM_P2_LAYOUT_FIX ; base exclusive V7(4), patch différentiel, aucune suppression. Voir HANDOVER.md pour tests et limites. 

2026-12-29 — MSS_HOME_PREMIUM_P9_INTERACTIVE_CARDS.zip : différentiel V8 + P8, actions sémantiques illustrées, retrait changelog Home, partage routeur Games/Darts, modes autres sports et préservation P8. Aucune suppression, aucun déploiement. Preuves/limites : HANDOVER.


### 2026-12-29 — Samsung Viewer V245 rebasé sur V10 (hook crash)
- **Référence exacte :** `Darts-Counter-V7(10).zip` ; correction précédente V245 réintégrée dans `src/App.tsx` **sans écraser** l'ajout V10 `winnerTeamRaw` / `winnerTeamIndex` (statistiques Baby-Foot).
- **Correction limitée :** `useViewerInteractiveBridge` déplacé dans `src/lib/viewer/ViewerInteractiveBridgeHost.tsx`, monté pendant le splash et dans le rendu normal ; `// @refresh reset` pour éviter la reprise du mauvais ordre de hooks après HMR.
- **Contrôle :** `tools/test-samsung-v245-boot-hooks.mjs` étendu pour préserver le correctif Baby-Foot. Tests statiques / compilation partielle seulement ; démarrage StackBlitz et synchronisation TV/téléphone réels toujours à vérifier après intégration.
- **Inchangés :** moteurs de jeux, historique, profils, NAS, modules de synchronisation V244, CSS TV, Android. Aucun déploiement exécuté.

## 2026-12-29 — HOME PREMIUM P11 RESPONSIVE HARMONY
Référence exclusive Darts-Counter-V7(1)(6).zip RC22 (SHA-256 59ab714453f456816f2ec4243ba20ad86ec0f58fc7e5144b0ca9a258412fccf6). Travail isolé sans push/déploiement. Grille mobile paysage 2×2 égale, header/rail/KPI proportionnés, tickers réels, rotation des informations à deux cellules, footer adaptatif, mesure du slot publicitaire corrigée uniquement pour P11. PC/TV/portrait conservés côté code. P1/P3/P9/P10/P11 et monétisation PASS ; P2 échoue déjà dans la référence. 80 budgets calculés, 81 combinaisons de pools. Typecheck et build final bloqués par dépendances absentes (npm E403) ; Chromium binaire absent, contrôle visuel et appareil réel non réalisés. Voir docs/MSS_HOME_PREMIUM_P11_RESPONSIVE_HARMONY.md pour le protocole et les limites.
