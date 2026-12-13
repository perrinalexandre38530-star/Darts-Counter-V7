# MSS Music Connect — P7-HF2 : rétablir YouTube pilote

Base : Darts-Counter-V7(37)(1) + P6 + HOTFIX_CONFIG_V37_P6 (déjà intégrés).
Ce ZIP contient seulement les fichiers créés/modifiés depuis cette base.

## Correctifs
- Le Client ID public de `MSS YouTube Music Production`, relevé sur la capture
  Google Cloud du 11/12, est désormais renseigné dans `[vars]` de `wrangler.toml`.
  Aucun secret Google ni identifiant personnel dans le patch. Le client de test
  MSS AUDIO TEST n'est pas utilisé. Vérifier la concordance avec Google Cloud
  si nécessaire (la valeur est lue depuis une capture, pas une API Google).
- Le pilote YouTube reste activé, l'ouverture publique reste désactivée.
- Vérification serveur du compte fondateur via Supabase, ou via le JWT NAS signé
  avec le `JWT_SECRET` déjà utilisé par MSS. Aucune confiance dans un e-mail
  fourni par le navigateur. Les jetons NAS invalides/expirés sont refusés.
- Si le bridge NAS donne une session sans access_token, la session Supabase
  existante est utilisée uniquement si son user.id correspond au compte MSS
  courant. Pas de modification de la session MSS ni des sauvegardes.
- Diagnostics distincts : session expirée, vérification serveur indisponible,
  accès pilote uniquement, configuration manquante, approbation en attente.
- Marqueur de déploiement `MSS Music · P7-HF2` si YouTube reste indisponible.
  L'endpoint déployé ajoute `revision: music-pilot-fix-20261213`.

## Installation / essai
1. Extraire à la racine. Si tu as modifié wrangler.toml après V37/P6,
   conserver tes modifications hors bloc MSS MUSIC CONNECT et fusionner ce bloc.
2. Redémarrer StackBlitz. La preview redirige toujours vers le site officiel
   car son origine OAuth dynamique n'est pas autorisée par défaut.
3. Déployer sur Cloudflare Pages via le workflow habituel (inclure les Functions
   et la configuration wrangler). Vérifier que le déploiement de production est terminé.
4. Ouvrir https://multisports-scoring.pages.dev/api/music/config directement :
   JSON version 1 + revision music-pilot-fix-20261213. Sans Authorization,
   youtube pending / pilot_sign_in est normal avant approbation Google.
5. Ouvrir https://multisports-scoring.pages.dev/ dans Chrome, Ctrl+F5, et utiliser
   le compte MSS fondateur habituel, pas simplement un compte Google connecté
   dans le navigateur. Réglages > Audio > YouTube > Connecter mon compte.
6. Si le bouton n'apparaît pas, le texte du diagnostic et le marqueur P7-HF2
   permettent de savoir si le nouveau déploiement est chargé. Si la session est
   refusée, renouveler la connexion MSS. Si le serveur ne sait pas vérifier une
   session NAS, vérifier le binding JWT_SECRET déjà existant côté Pages, sans
   jamais le copier dans le navigateur, le code ou les captures.
7. Ne modifier ni les permissions Google Drive ni l'état de validation Google.
   Ne pas activer MSS_MUSIC_YOUTUBE_PUBLIC avant approbation.

Spotify et TIDAL restent en attente de configuration développeur / autorisation;
Deezer en attente d'accès officiel; Plex inchangé.

## Vérification
11 suites audio exécutées avec Node 22.16 + --experimental-strip-types : OK.
Syntaxe TS/TSX vérifiée via TypeScript transpileModule. Tests simulés, sans
validation OAuth réelle. Le serveur réel n'a pas été accessible depuis cet
 environnement et le build Vite complet n'a pas été exécuté.
