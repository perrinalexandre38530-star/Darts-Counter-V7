# MSS Music P16 — pilote Bandcamp et délai Plex

Patch incrémental : appliquer sur V62 **avec P14 cumulatif déjà installé**. Il contient seulement les fichiers créés/modifiés par P16. P14, le lecteur global, les correctifs ambiance, OAuth, wrangler.toml, stockage et synchronisation ne changent pas. Ne pas remplacer un fichier plus récent venant d'une autre branche sans fusion.

## Bandcamp
Dans Bandcamp, ouvrir https://bandcamp.com/settings?pane=fan, rubrique Subsonic, générer les identifiants spécifiques. Dans MSS : Réglages > Audio > Comptes > Bandcamp β > Tester la connexion. Ne pas utiliser le mot de passe principal ni partager les identifiants. Le pilote utilise l'API officielle https://bandcamp.com/api/subsonic/rest/ (ping, getPlaylists, getPlaylist), POST HTTPS direct depuis le navigateur, jeton salé MD5 selon le protocole Subsonic, sans proxy MSS, sans stockage persistant. Le mot de passe dédié reste en mémoire pour consulter les titres, est effacé de l'entrée après lancement et abandonné à la déconnexion, au changement de compte MSS ou à la sortie du panneau. Pas de modification de la bibliothèque. Aucun streaming dans ce patch. Le pilote ne fait pas partie des sources actives de lecture : il ne modifie pas l'ambiance ni les autres comptes.

L'API Bandcamp est en bêta : CORS, support POST, réponses réelles et lecture audio doivent être validés en production. En cas d'échec, relever seulement le message du panneau, sans identifiant ni mot de passe. Ne pas désactiver la sécurité du navigateur. Les requêtes qui redirigent sont refusées. Aucune inscription développeur ni SIREN nécessaire pour ce test.

Référence : https://blog.bandcamp.com/2026/07/16/discover-improvements-and-subsonic-implementation/

## Plex
La récupération des profils Plex Home et la découverte des bibliothèques s'exécutent en parallèle après autorisation. Les scopes, jetons, mécanismes de connexion et règles de sécurité Plex restent inchangés. Un message explique la phase de connexion. Le temps réel dépend du nombre de serveurs, de leur réseau et de leurs temps de réponse.

## Tests
`node --experimental-strip-types tools/test-mss-music-bandcamp-p16.mjs`
`node --experimental-strip-types tools/test-music-plex-home-v2.mjs`
`node --experimental-strip-types tools/test-plex-music-account-v1.mjs`
`node --experimental-strip-types tools/test-mss-music-p14.mjs`
`node --experimental-strip-types tools/test-music-tidal-v1.mjs`
`node tools/guard-mss-music-player.mjs`
Puis `npm run build` et `node tools/verify-mss-music-build.mjs` (le marqueur P14 est volontairement inchangé car le lecteur global ne change pas).
Tests simulés JSON et transpilation réussis. L'essai Chromium XML n'a pas terminé dans l'environnement de travail. Build Vite complet, CORS et connexion réelle Bandcamp non vérifiés.
