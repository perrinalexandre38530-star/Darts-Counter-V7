# P7-HF4 — Correction Cloudflare Pages, base exacte V49

Cause identifiée : `functions/api/music/config.ts` utilisait `redirect: 'error'`
pour les deux appels serveur d'authentification. Selon la documentation Workers,
ce mode n'est pas activé par défaut avant la date de compatibilité 2026-12-22.
V49 utilise 2026-07-21 sans le flag `fetch_redirect_error`. Le runtime peut donc
rejeter l'appel avant l'envoi, alors que Node accepte ce mode. Cela correspond
au diagnostic SUPABASE_AUTH_UNREACHABLE affiché en production.

Référence : https://developers.cloudflare.com/workers/configuration/compatibility-flags/#reject-redirects-in-fetch

Correction : `redirect: 'manual'` sur les deux appels serveur. Toute réponse
3xx est refusée par le contrôle `!response.ok`, sans suivre la redirection ni
transmettre le jeton à une autre origine. Cache désactivé comme avant.
Aucun changement des Client ID, de wrangler.toml, des sessions MSS globales,
de Google Drive ou des sauvegardes. Le verrou pilote et la validation publique
restent inchangés. Le mode redirect:error côté navigateur/Node est conservé.

Installation : extraire à la racine du projet V49, déployer sur Cloudflare
Pages (frontend ET Functions), puis sur https://multisports-scoring.pages.dev/
ouvrir Réglages > Audio avec le compte fondateur, Ctrl+F5, Vérifier la disponibilité.
Le nouveau marqueur en cas de blocage est P7-HF4. Le bouton attendu est
CONNECTER MON COMPTE. Aucune opération Google Cloud requise.

Tests : 12 suites audio distinctes exécutées sous Node 22.16, réussies.
Le test HF4 simule l'interdiction de redirect:error dans le runtime Workers
et vérifie les cas Supabase et NAS, les réponses 302, 401, l'indisponibilité,
les comptes non autorisés et l'absence de session. Ce n'est pas un test réel
Cloudflare : aucun accès à la session de production, aucun build Vite complet.
Si un problème persiste, consulter la réponse JSON de /api/music/config dans
l'onglet Réseau (jamais les en-têtes de requête ni les jetons). Vérifier que la
révision est music-pilot-hf4-20261213. Un code HTTP 302/401/5xx donnera la
réponse réelle de l'autorité ; UNREACHABLE reste possible si le réseau échoue.
