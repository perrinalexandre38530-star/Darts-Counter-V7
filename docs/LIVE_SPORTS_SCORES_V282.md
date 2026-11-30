# V282 — Rétablissement des résultats multisports

Base : Darts-Counter-V7(7).zip + patch V281. Extraire uniquement les fichiers du patch à la racine. Aucune migration Supabase. Déployer le frontend ET les Functions Cloudflare Pages, puis mettre à jour le paquet Android si utilisé. Le routage natif reprend l'origine de production existante `https://multisports-scoring.pages.dev` ; sur le Web distant, les requêtes restent relatives. Les environnements locaux qui veulent utiliser un backend de développement doivent adapter `src/sportsLive/liveEndpoint.ts`.

## Diagnostic et portée

Le code précédent comportait des collecteurs sans résultats (pétanque, baby-foot, Mölkky), des sports sans collecteur structuré, des API dépendantes d'une clé et des chemins relatifs incompatibles avec une application native sans Functions locales. La production n'a pas été vérifiée. Le V282 affiche les scores complets, différencie zéro et score inconnu, expose les échecs et clés manquantes, recharge les archives même en cas d'échec fournisseur et ne transforme pas les actualités en résultats. Le Direct montre les derniers résultats distinctement lorsqu'il n'y a pas de vrai direct.

## Configuration fournisseur (Cloudflare Pages, côté serveur uniquement)

- Football : OpenFootball sans clé, en secours si le collecteur principal ne renvoie pas de score complet ; six championnats (Ligue 1/2, Premier League, Bundesliga, Liga, Serie A), saison courante et secours France saison précédente. Pas de score en temps réel via OpenFootball. `FOOTBALL_DATA_API_KEY` reste facultative mais nécessaire pour le fournisseur correspondant.
- E-sport : OpenDota, matchs professionnels Dota 2 terminés, scores = éliminations de la carte, vainqueur fourni par le serveur. `OPENDOTA_API_KEY` facultative. Pas de couverture de tous les jeux.
- Ping-pong : `TABLE_TENNIS_API_KEY` obligatoire, collecte récente et snapshot R2 partagé si `USER_DATA_BUCKET` existe, 2 h sur plan gratuit, 60 s sur Live/Complete. Les quotas restent applicables, y compris les recherches historiques et les misses simultanés sur plusieurs instances. Le cache ne prouve pas une connexion courante.
- Fléchettes : fournisseurs existants conservés, accès autorisés/clé selon configuration.
- `SPORTSDB_API_KEY` facultative : clé réelle adaptée à l'utilisation et au forfait. Vérification du catalogue accessible, quatre jours de résultats terminés. Aucune promesse de couverture d'une discipline ; pas de clé de démonstration présumée utilisable en production.
- Autres disciplines : imports officiels R2 et nouveau relais autorisé (voir ci-dessous). Pas de nouvelle source autonome garantie pour ces disciplines. Les épreuves individuelles demandent un modèle de classement spécifique, au-delà du modèle de match A/B.

## Relais officiel autorisé

Configurer `LIVE_MULTISPORT_FEED_URL` (HTTPS), `LIVE_MULTISPORT_FEED_TOKEN` (secret) et `LIVE_MULTISPORT_FEED_SPORTS` (liste d'identifiants séparés par des virgules). Le serveur effectue un GET avec `?sport=...` et `Authorization: Bearer ...`. Pas d'URL/jeton fourni par l'utilisateur final. Pas de redirection. Le relais doit être exploité par un opérateur autorisé à réutiliser les données de chaque organisme. Il n'est pas fourni par ce patch.

Réponse JSON : `{ "sport": "petanque", "competitions": [ ... ] }`. Chaque élément respecte `src/sportsLive/officialCompetitionFeed.ts` (sport exact, compétition, pays, saison, nom et URL de source, tables, bracket, matches, updatedAt). Maximum 24 fiches et 2 Mo par réponse, 3000 matchs par fiche. Les résultats incomplets sont écartés de l'aperçu. Les sources sans données ne sont pas déclarées connectées. Ce format A/B ne représente pas encore toutes les épreuves de course ou de fitness.

## Vérification après déploiement

`node tools/check-live-sports-production-v282.mjs`

Ou avec une autre URL de production : `node tools/check-live-sports-production-v282.mjs https://votre-site.example`.

Le contrôle interroge les onze sports et retourne un code non nul si un sport n'a aucun score complet ou si une requête échoue. Examiner les diagnostics `unconfigured`, `unsupported`, `unavailable`, `empty`. Un score en cache n'est pas une preuve de fraîcheur. Une couverture mondiale ne peut être déduite d'un test réussi. Aucun score n'est inventé.

Tests locaux : `node tools/test-live-scores-v282.mjs`, `node tools/test-live-score-coverage-v276.mjs`, `node tools/test-live-data-quality-v275.mjs`, `node tools/test-live-personal-agenda-route-v281.mjs`. La régression V276 est adaptée au nouveau contrat (seuls les scores complets remontent dans l'aperçu ; les imports bruts conservent les incomplets ; OpenFootball remplace le secours de démonstration). Réponses réseau simulées. Build complet, appareil Android et environnement de production non testés.

P3/P4/P5/P6/P7 priorisés ; V278–V281 (identités, statistiques et agenda) conservés. Comparaison Training/Awena et notifications personnelles restent à faire après validation de la collecte.
