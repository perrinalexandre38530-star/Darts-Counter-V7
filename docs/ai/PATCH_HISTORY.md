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
