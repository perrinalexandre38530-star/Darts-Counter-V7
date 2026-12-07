# MSS COMPÉTITIONS — P33 | Accès photo d'équipe

## Base impérative

Patch **différentiel** construit exclusivement contre `Darts-Counter-V7(65).zip`, qui contient déjà le P32 et **Match Connect P5**. Ne pas réappliquer P30/P31/P32 après P33. Aucun changement de tables Supabase, d'archives Match Connect ou de règles de tournoi.

## Nouveauté : photo privée entre plusieurs appareils

Le propriétaire de la publication spectateur (possédant sur l'appareil sa clé de publication) peut aller dans **Administration > Photos des rencontres · Accès équipe** ou dans la fiche d'un match > **Photos et scan > Accès privés**. Il crée une invitation nominative temporaire :

- **Consultation** : liste et téléchargement des photos privées du tournoi ; aucun droit d'écriture.
- **Consultation + dépôt** : mêmes droits, avec capture/galerie et synchronisation de **nouvelles** photos privées sur R2. Pas de remplacement d'une photo existante.
- **Durée** : 1, 7 ou 30 jours, 16 accès actifs maximum, révocables immédiatement depuis Administration.

Le code est affiché **une seule fois** (copie recommandée) et ne doit être transmis que par un canal privé. Sur le deuxième appareil : ouvrir la page du match via le QR spectateur, onglet **Photos / Scan**, développer « Accès privé aux photos », saisir le code, puis activer. Les droits concernent uniquement les photos de ce tournoi, pas l'édition de résultats, l'administration générale ou les autres compétitions. Le code est conservé dans `sessionStorage` (session du navigateur), **pas** dans l'URL spectateur ni dans les snapshots publics.

Les photos sont privées par défaut. **Seule la clé principale de l'organisateur** permet d'autoriser leur publication au QR, de les retirer du public ou de les supprimer du cloud. Révoquer un accès interdit les lectures et dépôts suivants ; les fichiers déjà téléchargés localement chez le collaborateur ne peuvent pas être récupérés à distance.

## Architecture et déploiement

- Route Cloudflare Pages **nouvelle** : `functions/api/public-competitions/[id]/photo-access.ts` (GET, POST, DELETE), distincte de `photos/[[path]]` pour éviter toute ambiguïté de routage.
- Les invitations sont des secrets aléatoires de 256 bits + UUID ; **seul leur hash** est conservé dans R2 dans le préfixe `public-competitions/v1/{id}/evidence-grants/`. Le code complet n'est renvoyé qu'à la création. Expiration vérifiée à chaque accès, suppression des invitations expirées à la création des suivantes.
- Le backend `photos/[[path]].ts` reconnaît les invitations valides pour les **GET privés** et les **PUT de nouvelles photos privées** réservés au rôle contributeur. Les **PATCH/DELETE**, ainsi que le remplacement de photos existantes, restent sous la seule capacité propriétaire.
- Réutilise `USER_DATA_BUCKET` (R2) et les publications spectateur P32 : **pas de migration SQL ni de secret Cloudflare supplémentaire**. Déployer frontend et fonctions ensemble.
- Les limites P32 restent : 12 photos R2 maximum par rencontre, 4 Mo par photo, JPEG/PNG/WebP validés. Aucun lien direct public vers une photo privée.

## Recette / tests

`npm run test:competition-photo-access:p33` : assertions sur création, consultation, dépôt, publication interdite, suppression interdite, remplacement interdit, autre tournoi, révocation, expiration et non-régression syntaxique.

`npm run test:competition-evidence:p32` : rétablit le chemin de test P32 manquant dans V7(65) (nouveau fichier `tools/test-competition-evidence-p32.mjs`), adapté au module P33.

Tests P30 OCR / P31 Match Connect, P27 saisie admin, P28 vues des phases et Match Connect P1/P4/P5 passés localement, sans modification de leur comportement.

**Limites** : ces accès sont des codes porteurs temporaires (non liés à un compte MSS nominatif). Ne pas les partager dans un groupe public. La gestion des rôles d'administration complets et la synchronisation des scores restent distinctes. Les documents déjà téléchargés peuvent être conservés même après révocation. Aucun build global, déploiement Cloudflare ou essai sur téléphone réel n'est inclus dans ce patch.
