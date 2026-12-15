# MSS Music Connect Universal P2 — base Darts-Counter-V7(13).zip

## Installation
Extraire à la racine du projet. Patch incrémental après Universal P1.1 (déjà dans V7(13)). Aucun changement de dépendance npm, de configuration Cloudflare ou de serveur.
- Web : `npm run build` puis déploiement habituel. Le centre de contrôle conserve la compatibilité avec l'ancien APK, sans choix de lecteur multiple tant que le nouveau plugin n'est pas installé.
- Android : reconstruire et installer l'APK avec le workflow MSS habituel. Activer Music Connect Universal et autoriser l'accès aux notifications dans les réglages Android. Jouer un morceau depuis une autre application et revenir dans MSS.
- Windows / PWA : toujours indisponible pour les sessions externes. Le contrat de métadonnées et le paramètre de préférence sont réutilisables par une future couche native. Aucune extension ni installation supplémentaire pour le web.

## Comportement
- Énumération de toutes les sessions autorisées qui publient un titre, hors MSS. Les sessions fermées durant l'énumération ne font pas échouer tout le relevé. La liste est dédupliquée par application. Seules les métadonnées du lecteur retenu sont remontées ; les autres entrées ne contiennent que l'identifiant local, le nom et l'état de lecture.
- Priorité : lecture effective, transitions/chargement, pause ; ordre système à priorité égale. Si plusieurs lecteurs sont détectés, un sélecteur compact permet de préférer un lecteur parmi ceux de même priorité. Un lecteur en pause ne prend jamais la place d'un lecteur qui joue. Préférence conservée uniquement en mémoire et remise à zéro lors de la désactivation ou perte de l'autorisation. Anciennes versions du plugin compatibles (champs `sources` et `sourceId` facultatifs).
- Interrogation toutes les deux secondes pendant la visibilité de MSS, rafraîchissement au focus, invalidation des réponses obsolètes après changement de préférence, désactivation ou masquage de l'application. Délai de réponse maximal côté JS de huit secondes, puis nouvelle tentative au prochain cycle. Aucun cache de titres sur disque, aucun envoi serveur ni capture audio. Une session native bloquée peut encore terminer côté Android ; sa réponse tardive est ignorée.
- Aucune modification du header, des lecteurs internes ou de la logique de sélection des plateformes : YouTube actif, Deezer grisé comme connexion directe, Plexamp et Bandcamp conservés. Une session Deezer externe reste détectable si elle publie ses métadonnées.

## Vérification
`node tools/test-music-universal-p2.mjs` (Node, TypeScript et JDK nécessaires) : 49 cas de priorité Java réelle, validation du contrat, déduplication, consentement, confidentialité, préférence, absence de chevauchement pendant le délai normal, désactivation, timeout/reprise, visibilité et révocation (hook et bridge simulés).
`node tools/test-music-universal-p1.mjs`, `node tools/guard-mss-music-player.mjs`, `node tools/test-topnav-p41-render.mjs`, `node tools/test-bandcamp-playback-p165.mjs`, `node tools/test-bandcamp-resilience-p166.mjs`, `node tools/test-bandcamp-queue-p167.mjs` : réussis.
Build Vite complet et Gradle/APK non exécutés : dépendances complètes et SDK Android non disponibles dans l'environnement de patch. Pas de validation sur un téléphone réel. Le comportement dépend de la qualité des sessions publiées par les lecteurs. Prochaine étape : couche native Windows (P3/P4), pas encore intégrée dans ce patch.
