# MSS Music Connect P23 — V50

Correctif reconstruit exclusivement sur Darts-Counter-V7(50).zip (P22 déjà présent).
Le précédent ZIP P23 n'était pas disponible dans cet environnement.

- Un interrupteur ON/OFF en tête du panneau de musique natif.
- ON ouvre les réglages d'autorisation Android si nécessaire ; le retour est détecté par le polling existant. L'autorisation reste sous le contrôle de l'utilisateur.
- OFF retire les métadonnées immédiatement. Le suivi natif reste local et dépend des sessions multimédias publiées par les lecteurs.
- Le navigateur mobile sans passerelle ne propose plus le téléchargement Windows ni les boutons de capture non pris en charge.
- Les services directs et réglages avancés restent accessibles dans des blocs repliables. Le secours OCR/AudD existant reste facultatif sur les navigateurs compatibles ; ON natif ne l'appelle pas.
- La détection native suspend temporairement l'ambiance MSS sans modifier son réglage enregistré. La reprise reste soumise aux préférences audio et à la route.
- Android mémorise l'activation dans ses préférences natives existantes. Windows conserve son consentement par session existant.
- Aucun APK ni EXE nouveau dans ce ZIP. Une nouvelle compilation Android est requise pour le nouveau panneau ; l'APK réelle et la détection sur appareil n'ont pas été testées. La version web seule ne peut pas lire les sessions du téléphone.

## Contrôles
`node tools/test-music-universal-p23.mjs` (nouveau test simulé)

Tests exécutés : P1, P2, P5, P6, P9, P22, garde HMR, rendu TOPNAV P4.1, P23. Les tests P2/P5 compilent également la classe Java de priorité (49 + 144 cas). Aucun build Vite complet ni compilation APK/EXE effectué.

Intégration : extraire à la racine du projet V50 ou utiliser `git apply --check MSS_MUSIC_P23_V50.patch` puis `git apply MSS_MUSIC_P23_V50.patch` depuis la racine. Ne pas appliquer les deux formats successivement.
