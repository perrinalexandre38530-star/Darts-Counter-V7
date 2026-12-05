# CHALLENGE ONLINE P5 — Notifications et suivi des défis

Base : Darts-Counter-V7(11).zip.

## Déploiement
Le P5 nécessite la table `challenge_online_notification_reads`. Le script `cloudflare/challenge-online-p5.sql` est déjà présent dans le ZIP de référence. Avant de déployer le frontend et la route API, exécuter depuis la racine :

```powershell
npx wrangler d1 execute multisports-challenge --remote --file=./cloudflare/challenge-online-p5.sql
```

La migration est idempotente et ne supprime aucune donnée. La définition est également présente dans le schéma D1 complet.

## Fonctionnement
- Notifications internes : invitations reçues, résultats/refus pour l'expéditeur et annulations pour le destinataire.
- Compteur actualisé toutes les 45 secondes, lors du retour au premier plan et après les actions de gestion. Pas de push système.
- Lecture explicite par notification ou page de 20, synchronisée par compte.
- Filtres serveur sur la liste paginée des défis, accès direct sécurisé à un défi.
- Les événements sont dérivés des invitations existantes : les anciennes invitations et clôtures peuvent apparaître non lues.

## Vérification
`node --experimental-strip-types tools/test-challenge-online-p5.mjs` (Node 22, SQLite, D1/R2/auth simulés). P3, P4 et TRIPLE IMPACT vérifiés. Contrôle syntaxique TS/TSX effectué, build complet et contrôle visuel non effectués.

Les variantes personnalisée/adaptative TRIPLE IMPACT et les 12 modes encore non compatibles avec les défis complets ne font pas partie de cette livraison.
