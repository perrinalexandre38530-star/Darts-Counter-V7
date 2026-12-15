# MSS Music Connect Universal P1 — base Darts-Counter-V7(12).zip

## Installation
Extraire ce patch à la racine du projet en écrasant les fichiers correspondants.
- Web : `npm run build`, puis déploiement habituel. Aucun nouveau serveur ou secret.
- Android : reconstruire l'APK avec le workflow Android MSS habituel (par ex. `npm run android:build:debug`), installer la nouvelle version, ouvrir le centre de contrôle > MSS MUSIC CONNECT · UNIVERSAL / ANDROID, activer et autoriser l'accès dans les réglages Android. Lancer un lecteur externe puis revenir dans MSS.
- PC / PWA : la détection des sessions des autres applications reste indisponible. Le panneau l'indique ; aucune extension requise ni proposée. La passerelle Windows native et son installateur restent à développer.

## Comportement
- Contrat commun `src/lib/universalMusic.ts` (source, titre, artiste, album, pochette JPEG locale, lecture/pause, position et durée facultatives en secondes). Validation stricte des métadonnées et exclusion des URL distantes et champs supplémentaires.
- Android interroge uniquement les MediaSession autorisées, toutes les deux secondes pendant que MSS est visible. Pas de liste fermée de lecteurs, pas de capture audio, pas de lecture du contenu des notifications, pas de stockage de titres ni envoi serveur par le module. La source est le nom connu ou le libellé Android (identifiant du paquet en dernier recours). MSS lui-même est exclu. Seules les sessions avec titre sont retenues ; lecture effective avant chargement puis pause, ordre système en cas d'égalité.
- La pochette est le bitmap exposé par le lecteur, réduit à 128 px au maximum. Durée et position si fournies. Les métadonnées peuvent concerner d'autres médias (vidéo, podcast) si le lecteur les expose.
- Le titre et l'artiste réutilisent la topnav existante. Pas de changement de dimensions. L'ambiance MSS et les lecteurs intégrés ne démarrent pas en concurrence lorsque la session externe détectée joue (politique existante conservée). L'arrêt ou la pause externe n'impose pas de reprise automatique de l'ambiance.
- Deezer direct désactivé/grisé dans le centre de contrôle et Réglages > Audio, même en cas d'ancienne sélection mémorisée. L'extension P17.2 n'est plus utilisée par l'interface ; ses fichiers historiques restent sur disque (pas de suppression dans un patch ZIP). Elle n'est ni nécessaire ni proposée. Si déjà installée, elle peut être désinstallée. Deezer reste détectable par la passerelle Android.
- YouTube (P1.1) : bouton toujours actif et en couleur, même pendant le chargement de la configuration OAuth. Les contrôles d'autorisation du compte et le lecteur officiel sont inchangés. L'ouverture de YouTube Music via le panneau Android reste possible.
- MSS Music, Plexamp, Bandcamp bêta : conservés. Spotify, Qobuz, TIDAL, Apple Music n'ont pas été réintroduits dans les comptes actifs. Aucune modification des sauvegardes ni de la synchronisation.

## Vérification
`node tools/test-music-universal-p1.mjs` : normalisation, consentement, confidentialité de la pochette, états des fournisseurs, contrats source Java, syntaxe TS/TSX.
`node tools/test-topnav-p41-render.mjs` : rendu simulé, Deezer désactivé, YouTube autorisé/non autorisé, session VLC, retrait du suivi PC, changements de menus.
`node tools/guard-mss-music-player.mjs` : garde-fou musique.
`node tools/test-bandcamp-resilience-p166.mjs` et `node tools/test-bandcamp-queue-p167.mjs` : non-régression audio simulée.
`node tools/test-deezer-connect-p171.mjs` : ancienne passerelle externe (non exposée dans l'interface) et contrat natif.

Les tests ne prouvent pas la compatibilité des lecteurs réels. Build Vite complet et Gradle/APK non exécutés : dépendances du projet et SDK Android absents de l'environnement de patch. Pas de test sur téléphone ni Windows. Une autorisation Android est requise et la disponibilité dépend des sessions publiées par les lecteurs.
