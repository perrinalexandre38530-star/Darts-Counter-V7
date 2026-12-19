MSS ANDROID RC18 / code 19 — P3 — référence Darts-Counter-V7(73).zip

Installation : extraire à la racine du projet, en acceptant les remplacements.
Aucun renommage ni migration supplémentaire demandé par ce patch.
Lancer npm run typecheck. Ne pas exécuter --write-baseline. Si le contrôle réussit, lancer npm run android:play:aab.

Corrections ciblées : interfaces navigation/jeu, historique X01, accès aux tableaux et éléments facultatifs, statistiques, Bandcamp, ScoreRace/JDC, Perfect Segments et tests.
Vérifications : transpilation syntaxique des sources modifiées (TypeScript 5.8.3), tests ScoreRace P3, JDC, Bandcamp P16.5/P16.6/P16.7, Perfect Segments challenge et training.
Les tests Perfect Segments ont été exécutés via un résolveur temporaire des imports TS dans le banc de test, non inclus dans le projet.
Le typecheck global TypeScript 5.9.3 n'a pas été exécuté : dépendances indisponibles, DNS du registre npm inaccessible. Ce correctif reste partiel. Les imports .ts utilisés aussi par les tests Node n'ont pas été changés à ce stade. Aucune modification du tsconfig, de la baseline, des paramètres Android ou de la signature.

Fichiers modifiés :
src/App.tsx
src/components/DuelHeaderCompact.tsx
src/components/gameplay/ScoreRacePremium.tsx
src/components/settings/AudioSettingsPanel.tsx
src/components/settings/BandcampPilot.tsx
src/components/settings/ExternalPlaylistPlayer.tsx
src/components/settings/MusicAccountPlaylists.tsx
src/lib/bandcampPilot.ts
src/lib/bandcampPlayback.ts
src/lib/bandcampSession.ts
src/lib/historyFinalPresentation.ts
src/lib/historyIncidentRecovery.ts
src/lib/scoreRace/engine.ts
src/lib/scoreRace/jdcEngine.ts
src/lib/tournaments/linkedX01Summary.ts
src/lib/x01HistoryTvStats.ts
src/lib/x01v3/x01LegOverlayV3.tsx
src/pages/Checkout170Play.tsx
src/pages/CricketPlay.tsx
src/pages/HistoryPage.tsx
src/pages/PerfectSegmentsTrainingPage.tsx
src/pages/Settings.tsx
src/pages/ShanghaiPlay.tsx
src/pages/SpiderConfig.tsx
src/pages/StatsHub.tsx
src/pages/X01End.tsx
src/pages/X01PlayV3.tsx
tools/test-perfect-segments-challenge.ts
tools/test-perfect-segments-training.ts
