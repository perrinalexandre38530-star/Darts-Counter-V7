# MSS Music Connect P6 — V37(1)

Patch uniquement : extraire à la racine du projet. Les données utilisateur, sauvegardes,
Google Drive, historiques et moteurs de compétition ne sont pas modifiés. Le Service
Worker et les en-têtes HTTP sont modifiés uniquement pour les trois routes audio.

## État réel

- Spotify : OAuth Authorization Code + PKCE, accès en lecture seule aux playlists
  possédées/suivies, pagination, renouvellement en mémoire et erreur de consentement.
- TIDAL : OAuth PKCE déjà présent, playlists créées/favorites ; un échec total de la
  bibliothèque ne se présente plus comme une bibliothèque vide. Les limitations de
  l'API et le lecteur officiel ne sont pas contournés.
- Deezer : reste en attente d'accès officiel ; aucun formulaire d'identifiants, scraping
  de cookies, ni API privée. Il ne faut pas simuler une connexion.
- YouTube : aucune modification des scopes ni du Client ID de production ; ouverture
  publique toujours désactivée. Le rechargement de configuration réagit désormais à
  l'arrivée tardive de la session MSS. Les erreurs réseau ou réponses non JSON sont
  distinguées d'une activation en attente. Le serveur réel n'a pas été vérifié.

## Configuration une seule fois (développeur, pas utilisateur)

Spotify : https://developer.spotify.com/dashboard ; accès Business pour une application
publique : https://developer.spotify.com/business. Créer/configurer l'application MSS,
puis enregistrer les URI de retour exactes pour les origines réellement utilisées :

- https://multisports-api.fr/music-oauth.html
- https://multisports-scoring.pages.dev/music-oauth.html

Pour TIDAL, https://developer.tidal.com/ : créer une application, enregistrer les mêmes
URI de retour, vérifier la disponibilité des scopes user.read, collection.read,
playlists.read sur le portail. Pour les deux plateformes, le client doit accepter PKCE
sans secret côté navigateur. Ne jamais coller le client secret dans une variable VITE.

Dans les paramètres d'exécution Pages (ou les variables [vars] de wrangler.toml),
configurer les seuls IDs publics MSS_MUSIC_SPOTIFY_CLIENT_ID et MSS_MUSIC_TIDAL_CLIENT_ID.
Les anciens bindings VITE_MUSIC_*_CLIENT_ID sont lus par la Function s'ils existent
à l'exécution ; une variable Vite de build seule ne suffit pas en production.

Les flags MSS_MUSIC_SPOTIFY_PILOT et MSS_MUSIC_TIDAL_PILOT sont volontairement false.
Après autorisation du service pour un essai, passer uniquement le flag PILOT concerné
à true et redéployer. Seul un utilisateur MSS fondateur vérifié par Supabase peut alors
obtenir l'ID. Les flags PUBLIC doivent rester false jusqu'à l'autorisation officielle.
L'autorisation API ne vaut pas droit de diffusion publique de musique dans un tournoi.
Spotify est prévu pour un usage personnel ; vérifier la compatibilité des conditions
Business avec MSS avant toute activation publique.

## Diagnostic YouTube / configuration inaccessible

Sur le domaine Cloudflare Pages, ouvrir /api/music/config dans un onglet. Sans jeton
MSS, une réponse JSON version 1 avec statut pending est normale tant que PUBLIC=false.
Si la réponse est HTML, 404 ou 5xx, vérifier le déploiement des Pages Functions (le
serveur Vite seul ne fournit pas cette route). Ne pas désactiver la protection publique.
Pour le pilote, se connecter à MSS avec un compte fondateur vérifié, puis ouvrir AUDIO.
Si le statut reste en attente, vérifier le binding d'exécution du Client ID de production
et les flags PILOT/PUBLIC sans toucher au projet Google en cours d'examen.
Ne pas publier de jetons d'accès MSS ni de secrets dans une capture.

## Tests

Node 22.16+ : `node --experimental-strip-types tools/test-mss-music-connect-p6.mjs`.
Les tests sont simulés : ils n'attestent pas l'accès aux comptes réels ni le build Vite.
P7 = essais réels avec plusieurs comptes/appareils après configuration et approbations.
