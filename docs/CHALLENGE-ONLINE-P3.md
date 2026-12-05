# Challenge ONLINE — P3

## Installation

Appliquer les fichiers de ce patch à la racine du projet. Avant le déploiement du frontend et de la Pages Function, appliquer la migration additive D1 :

```sh
npx wrangler d1 execute multisports-challenge --remote --file=./cloudflare/challenge-online-p3.sql
```

La migration est idempotente et ne supprime aucune donnée existante. Les bindings existants CHALLENGE_DB et USER_DATA_BUCKET sont conservés.

## Fonctionnement

La vitrine propose les règlements publics, le rejeu exact par code MSS1, la publication d'un règlement sans score et l'espace MES DÉFIS. Un défi fige le meilleur résultat public vérifié de l'expéditeur, sur le même règlement que le résultat du destinataire. Une seule réponse validée par invitation. Le destinataire peut refuser, l'expéditeur annuler. La publication publique du résultat de la réponse reste distincte de la validation du duel. Limites : 30 invitations en attente et 50 règlements publiés par compte.

La réponse est recalculée côté serveur à partir du journal saisi ; ce contrôle n'est pas une preuve physique de lancer. Le compte ONLINE doit être associé à un profil local. La compatibilité couvre 38 moteurs Arcade indépendants, Triple Impact, les chaînes et Fish the Fish. Les sept modes historiques déjà classables et six modes dépendant des adversaires ou équipes ne disposent pas encore du protocole P3 complet.

## Vérification locale

```sh
node --experimental-strip-types tools/test-challenge-online-duels.mjs
node --experimental-strip-types tools/test-challenge-triple-impact.mjs
node --experimental-strip-types tools/test-challenge-arcade-online-v1.mjs
python tools/test-challenge-online-standings.py
```

Tests D1 via SQLite et authentification/R2 simulés. Le build complet, le déploiement distant et le rendu sur appareils doivent être vérifiés dans l'environnement cible.
