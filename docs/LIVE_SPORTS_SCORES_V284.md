# MSS Live Sports V284 — collecte structurée et ping-pong
Base stricte : Darts-Counter-V7(27).zip (V283 présent).

## Installation
Extraire à la racine, déployer les Pages Functions Cloudflare et le frontend. Mettre à jour Android si nécessaire. Aucune migration Supabase.

## Ping-pong : configuration indispensable
1. Créer une clé sur https://tabletennisapi.com/ (offre gratuite : 50 appels/jour annoncés, périmètre et quotas susceptibles d'évoluer).
2. Dans Cloudflare > Workers & Pages > projet multisports-scoring > Settings > Variables and Secrets > Production, ajouter **TABLE_TENNIS_API_KEY** comme secret. Ne jamais coller la valeur dans le frontend, un ZIP ou Git.
3. Redéployer. Vérifier https://multisports-scoring.pages.dev/api/sports-live/pingpong/health?v=284 : `revision:284`, `configured.tableTennis:true`.
4. Ouvrir https://multisports-scoring.pages.dev/api/sports-live/pingpong/overview?lang=fr&v=284 puis vérifier `results` et `scoreDiagnostics`. La présence de clé ne prouve pas sa validité. Free ne garantit pas le direct temps réel ni l'archive historique complète.

Le parseur suit les côtés a/b, les IDs individuels imbriqués et les pages de 50 selon la documentation https://tabletennisapi.com/documentation/endpoints/matches. Au plus 2 pages aujourd'hui + 4 hier + usage en Free, snapshot 4 h, donc 42 appels/jour théoriques hors historique manuel, cache régional, erreurs et redéploiements. Les pages obtenues restent utilisables si la suivante échoue ; avertissement si partiel. En Live/Complete : snapshot 2 min, 4+8 pages maximum, hors recherche explicite. Les résultats anciens avec vainqueur incohérent sont écartés. La recherche d'édition refuse les catalogues partiels pour éviter d'attribuer une compétition ambiguë ; la fiche de matchs signale les limites.

## Flux autorisés supplémentaires, tous sports
La variable historique LIVE_MULTISPORT_FEED_URL/TOKEN/SPORTS continue à fonctionner. Nouveau secret optionnel LIVE_MULTISPORT_FEEDS_JSON, format tableau de `{id,sport,url,token}`, maximum 4 sources par sport (legacy compris), 44 entrées. Exemple de forme UNIQUEMENT, à remplacer par des endpoints réellement autorisés :
```json
[{"id":"club-a","sport":"molkky","url":"https://example.invalid/scores","token":"REMPLACER"}]
```
Chaque relais doit exposer le contrat `{sport, competitions:[...]}` de `src/sportsLive/officialCompetitionFeed.ts`; une API fédérale au format différent nécessite un adaptateur. Le serveur ajoute `?sport=...`, envoie Bearer, exige HTTPS, refuse les redirections et ne publie ni URL de configuration ni token. Les IDs de matchs sont séparés par relais. Un échec ne bloque pas les autres. Ne pas configurer un annuaire HTML ou une URL fictive. La même rencontre publiée par deux fournisseurs distincts peut rester en double tant qu'aucun rapprochement fiable n'existe.

Sports actuels : darts, petanque, pingpong, babyfoot, molkky, foot, esports, tossit, dicegame, running, fit. Pétanque, baby-foot, Mölkky, running, fitness, Tossit et Dice Game : aucun nouveau flux autonome validé dans ce patch. Il faut des données réutilisables et, pour les disciplines de classement, un modèle de classement approprié (ne pas inventer des confrontations). Les résultats de PongIQ sont documentés via une API publique mais ses endpoints n'ont pas répondu à notre vérification ; non intégré.

## Contrôle après déploiement
```sh
node tools/check-live-sports-production-v284.mjs
```
Le script est en lecture seule et retourne un code non nul si une discipline ne fournit aucun résultat. Il distingue un déploiement incorrect, un fournisseur vide et les erreurs réseau. En cas de problème, transmettre sa sortie sans clé ni secret.

## Tests
`node tools/test-live-scores-v284.mjs` : réponses simulées, 51 scores ping-pong distincts, ordre des côtés et identifiants, score manquant/unconfirmed exclus, suppression de fixture terminée, trois relais dont un en panne, onze sports. V275/V276/V282/V283 régressions ciblées. Le test V281 agenda ancien échoue sur la résolution d'un module .ts dans Node 22.16 ; pas de validation du build complet, Android ni production (réseau inaccessible depuis l'environnement de travail).
