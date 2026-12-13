# HOTFIX — Connexions musicales StackBlitz / V37 + P6

Extraire à la racine du projet V37(1) après P6. Uniquement les fichiers modifiés/créés.

## Cause
Vite ne fait pas tourner les Pages Functions. `GET /api/music/config` arrivait
sur le fallback HTML de la SPA. La même erreur peut exister en production si
les Functions n'ont pas été déployées. Ce dernier point n'a pas été vérifié en réel.

## Correctif
- Middleware Vite (dev et preview) limité à GET /api/music/config. Il relaie
  exclusivement vers https://multisports-scoring.pages.dev/api/music/config.
  Aucun cookie, aucun redirect, aucun cache, aucun secret de service. Seul le
  bearer MSS de la requête est transmis à ce serveur MSS fixe pour le pilote.
- Les états pilote, approbation en attente et configuration manquante sont distincts.
- Sur une origine de preview non autorisée, bouton d'ouverture du site officiel.
  Les sessions musicales ne traversent pas les origines. Pour effectuer un essai
  directement en Vite, le développeur peut autoriser l'origine exacte chez le
  fournisseur, puis définir VITE_MUSIC_DEV_OAUTH_ORIGIN à cette même origine
  dans son environnement Vite. Redémarrer Vite. Aucun identifiant à saisir dans MSS.
- Les domaines OAuth officiels prévus sont multisports-api.fr et
  multisports-scoring.pages.dev. Les flags PUBLIC ne sont PAS modifiés.
- Aucun changement des sauvegardes, de Google Drive ou de la synchronisation.

## Vérification réelle
1. Redémarrer StackBlitz après remplacement de vite.config.ts.
2. Déployer aussi le projet complet avec Pages Functions sur Cloudflare (workflow habituel).
3. Ouvrir https://multisports-scoring.pages.dev/api/music/config : une réponse JSON
   version 1 est attendue. Sans session, YouTube pending est normal avant approbation.
4. Sur https://multisports-scoring.pages.dev, connecter le compte MSS fondateur,
   puis Réglages > Audio > YouTube. Le bouton CONNECTER MON COMPTE doit apparaître
   si le Client ID de production et le pilote sont configurés.
5. Si le message configuration manquante apparaît : dans le wrangler.toml du
   projet de production, sous [vars], renseigner une fois le Client ID public de
   MSS YouTube Music Production (projet multisports-scoring, pas MSS AUDIO TEST)
   dans MSS_MUSIC_YOUTUBE_CLIENT_ID, ou fournir ce binding à l'exécution Pages.
   Vérifier MSS_MUSIC_YOUTUBE_PILOT = "true" et MSS_MUSIC_YOUTUBE_PUBLIC = "false".
   Redéployer. Ne pas renseigner de secret Google dans Vite ni dans le code.
6. Si statut pilote uniquement : vérifier la session MSS fondateur, et non le
   compte YouTube que l'on souhaite connecter. Aucun besoin de modifier Google Drive.

Spotify et TIDAL restent en attente de configuration/autorisation. Deezer reste
bloqué par l'accès officiel. Plex n'est pas touché. Ce patch ne simule pas de connexion.

## Tests
`node --experimental-strip-types tools/test-mss-music-connect-config-hotfix.mjs`
+ 9 suites audio existantes réussies, syntaxe TS/TSX vérifiée. Le build complet,
la connexion réseau WebContainer et l'OAuth réel ne sont pas attestés ici.
