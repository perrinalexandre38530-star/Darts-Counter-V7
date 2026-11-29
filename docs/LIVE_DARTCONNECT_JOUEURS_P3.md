# LIVE SPORTS — Joueurs P3 (base V7(26)(1))

## Accès
LIVE SPORTS > Fléchettes > Résultats > JOUEURS · FAVORIS. Le formulaire existant interroge les résultats multi-fournisseurs et les partitions R2 ; le bouton de page suivante reste visible en mode joueurs. Les profils sont dérivés des matchs effectivement chargés, pas d'un annuaire mondial exhaustif. Ouvrir un joueur puis RECHERCHER TOUT L’HISTORIQUE lance une recherche nominative sur son fournisseur, toutes années, tous pays et niveaux ; continuer avec les pages suivantes. Retour au répertoire pour changer de joueur. Les profils d'un même fournisseur avec ID commun sont regroupés ; sans ID, rapprochement indicatif nom normalisé + nationalité publiée. Aucun rapprochement inter-fournisseurs sans mapping vérifié. La nationalité n'est jamais déduite du lieu du tournoi.

## Données
- Historique des matchs, compétitions par saison/pays/source, finales explicitement gagnées et H2H sur les matchs chargés.
- 3DA/9 premières : moyennes arithmétiques des moyennes de match publiées, non pondérées ; couverture indiquée. 180 : somme des valeurs publiées, couverture indiquée. Doubles : somme des hits / somme des tentatives sur les matchs avec deux valeurs valides. Valeurs inconnues distinctes de zéro. Aucun titre officiel déduit d'une finale.
- Favoris de joueurs et compétitions/ligues présentes dans les historiques, persistés dans localStorage de cet appareil. Un favori de compétition relance une recherche par saison, pays, compétition et fournisseur. Pas de synchronisation multi-appareil, notifications ou registre autonome de clubs (aucun identifiant club structuré fourni).
- La déduplication locale conserve les identifiants stables DartConnect/DartsAPI et distingue les fournisseurs ; les limites de déduplication et d'archivage du serveur P2 restent inchangées. Des homonymes restent possibles sans ID et une source peut utiliser des alias. Aucun rapprochement forcé des profils entre sources.
- Aucun nouveau secret, schéma R2 ou déploiement de worker spécifique à P3. L'autorisation et le flux réel DartConnect P1/P2 restent nécessaires ; aucune extraction non autorisée.
- Les libellés nouveaux sont en français comme l'explorateur existant ; traductions et vérification visuelle multi-appareils à faire.

## Tests
`node tools/test-live-darts-player-directory-p3.mjs`
`node tools/test-live-dartconnect-details.mjs`
`tsc --noEmit --strict --target es2022 --moduleResolution bundler --module esnext src/sportsLive/dartsPlayerDirectoryModel.ts`
Tests hors ligne, données fictives. Transpilation TSX, pas de compilation complète ni test navigateur/Android. Déployer les fichiers avec l'application via le processus habituel.
