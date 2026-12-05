# CHALLENGE ONLINE — P4

Base : Darts-Counter-V7(7).zip. Patch différentiel, sans remplacement des autres travaux.

## Déploiement

Le P3 a déjà sa propre migration. Le P4 ajoute une table et trois index. Depuis la racine du dépôt, après extraction du patch :

```powershell
npx wrangler d1 execute multisports-challenge --remote --file=./cloudflare/challenge-online-p4.sql
```

Confirmer l'exécution, vérifier la réussite, puis déployer le frontend et la route `/api/challenge/leaderboard` du même commit. Le SQL P4 est idempotent et ne supprime pas les tables/records existants. `challenge-leaderboard-d1.sql` est aussi mis à jour pour les nouvelles installations. Le P4 doit être migré **avant** le nouveau backend : une soumission écrit maintenant le reçu, le score global et l'essai de période dans la même transaction D1.

## Périodes et activité

- Global : comportement antérieur, records historiques conservés.
- Semaine (lundi), mois, année : périodes civiles UTC, basées sur **la date de publication serveur**, pas une date de partie déclarée par le client. Les anciennes performances ne sont pas inventées ni recopiées à partir de `updated_at` ; l'historique précis commence à P4. Une tentative moins bonne que le record global peut être le meilleur score de la période. Les doublons sont ignorés par clé objectif/scope/joueur/match.
- Classements, podium, rang personnel, pays, comparaison : même règle de tri et même clé de règlement que le global, avec pagination. La liste montre la vérification du journal lorsqu'elle est connue. « Journal contrôlé » signifie recalcul du résultat depuis les impacts saisis, et non certification physique de la partie. Les anciens formats de publication sont identifiés comme résultats déclarés.
- Les détails de période sont des résumés D1, pas le journal du record global R2, qui pourrait concerner une autre partie. Le rejeu du score de période est disponible sur les règlements compatibles. Les invitations P3 continuent à figer le record global, donc leur bouton n'est pas présenté dans une période.
- Activité : publications publiques seulement, six séances par page, une ligne par joueur/match même si une chaîne publie plusieurs objectifs. La première catégorie publiée est présentée et le nombre de catégories est indiqué. Le lien ouvre le classement du règlement exact, y compris les paramètres de sets/legs. Aucune invitation privée n'est publiée. Les identifiants internes de compte et de match ne sont pas renvoyés dans ce flux.
- Les profils de classement sont joints à l'identité courante du compte, donc une mise à jour de nom/visuel/pays se reflète dans les périodes et le flux. Le correctif Arcade/Triple Impact utilise la même identité que les autres challenges.

## Compatibilité

Le DÉFI FANTÔME rejoint le système indépendant : les points proviennent uniquement des impacts et du nombre de volées ; l'ancien fantôme du joueur sert de repère visuel, n'intervient pas dans le résultat publié. 39 moteurs Arcade indépendants, 42 modes à rejeu et défis (y compris les trois modes spécialisés), 49 modes classables sur 54. Les sept exercices classiques restent classables mais ne disposent pas encore du protocole de défi à règlement figé. Les cinq modes dépendant des adversaires/équipes nécessitent un contrat de match partagé (Architectes, Copie exacte, Relais parfait, Guerre des territoires, Revanche), non inclus dans P4.

## Vérification locale

Node 22 :

```bash
node --experimental-strip-types tools/test-challenge-online-p4.mjs
node --experimental-strip-types tools/test-challenge-online-duels.mjs
node --experimental-strip-types tools/test-challenge-arcade-online-v1.mjs
node --experimental-strip-types tools/test-challenge-triple-impact.mjs
node --experimental-strip-types tools/test-challenge-chains-v3.mjs
node --experimental-strip-types tools/test-challenge-chains-v4.mjs
node --experimental-strip-types tools/test-challenge-fish-the-fish-p2.mjs
python tools/test-challenge-online-standings.py
```

Tests API sur SQLite, Auth et R2 simulés. Build global, vérification graphique et déploiement Cloudflare réel à réaliser sur le dépôt de travail. P4 ne contient pas encore de notifications, de variantes personnalisée/adaptative de Triple Impact ni de classement multijoueur contextuel.
