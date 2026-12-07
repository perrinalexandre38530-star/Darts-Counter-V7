# LIVE SPORTS V288 — correctif ciblé sur V7(89)(1)

## Installation
Extraire le ZIP à la racine du projet, en remplaçant les fichiers portant le même nom. Ce correctif contient les fichiers V287 qui manquaient dans le ZIP de référence, ainsi que les changements V288. Ne pas remplacer le projet entier par ce ZIP.

1. Construire et déployer **le frontend et les Functions** depuis la racine : `npm run deploy:pages`.
2. Vérifier la révision du serveur : `node tools/check-live-sports-production-v288.mjs`.
3. Vérifier dans l’application le bandeau `UI V288 · API 288`. Si le serveur reste en V286, l’interface affiche explicitement l’écart.

## Cause constatée le 7 décembre 2026
La production répondait en V286. Le collecteur de pétanque renvoyait zéro score, les imports officiels et les archives R2 étaient vides ; DartsAPI, DartConnect, DartUP, Table Tennis API, TheSportsDB, football-data et relais fédérations n'étaient pas configurés. Les fichiers V287 n'étaient pas intégrés dans V7(89)(1). Un changement visuel ne pouvait pas corriger cette absence de données.

## Résultats accessibles dès le chargement du frontend
75 scores datés, publiés et vérifiés le 7 décembre 2026, intégrés dans un petit module partagé frontend/worker et identifiés `ARCHIVE` :
- Fléchettes : 35 rencontres PDC, Players Championship Finals, Grand Slam, World Youth Championship.
- Pétanque : 27 rencontres, Mondial de Khon Kaen (15) et Championnat départemental des clubs Open de l'Oise (12, D1/D2/D3).
- Tennis de table : 13 rencontres, Pro A Messieurs (5) et championnat jeunes par équipes du Doubs (8).
Chaque score conserve sa date de match, son adversaire, la compétition et l'URL de publication. Les scores ne sont pas déclarés en direct. Les archives ne sont pas une mesure de la couverture automatique. Les résultats d'une compétition de clubs ne sont pas les scores d'une partie individuelle. Les sources de ces résultats sont attribuées au fournisseur réel (PDC, FFTT, Prono Pétanque, PétanqueLand, CA Pontarlier), pas à une fédération qui n'a pas fourni directement les données. Les scores sont des faits, pas des articles recopiés.

## Collecte automatique
- Collecteur PDC : lecture bornée de feuilles de résultats explicites (store.pdc.tv/news et pages publiques vérifiées). Seuls les scores isolés sous un bloc de résultats, avec compétition, date et tour identifiables, sont admis. Pas d'interprétation de titres ou de scores dans le récit. Découverte limitée à 5 pages par relevé, cache 3 minutes.
- CDAM Tennis de Table : lecture du tableau public d'une poule des Alpes-Maritimes, avec validation des équipes et scores complets. Date précise de rencontre laissée inconnue si non publiée. Pas de date inventée.
- V287 réintégré : n01 (scores individuels et équipes terminés, API publique), PongIQ (API publique, disponibilité des scores dépend des tournois publiés), Tournament.app (configuration/clé par sport et cibles autorisées nécessaires).
- En cas d'API MSS indisponible ou ancienne, tentative directe des API publiques n01/PongIQ depuis le navigateur, sous réserve de CORS. Les archives intégrées restent visibles indépendamment de ces appels.
- Sélection équilibrée des compétitions et filtres Tous, Grands circuits, Semi-pro, Clubs/amateurs. Les niveaux non confirmés ne sont pas devinés.
- Isolation par sport, déduplication et priorité aux résultats récupérés sur leur équivalent embarqué.

## Vérifications et limites
`node tools/test-live-scores-v288.mjs` : tests du moteur sur 11 sports via réponses simulées, vérification des 75 archives et des lecteurs de feuilles, filtres, isolation, scores nuls, identités et pagination n01. Le script de production distingue les scores d'archive des autres scores ; un sport avec des archives seules reste signalé comme non couvert par les autres flux.
Les pages publiques de référence ont été consultées réellement mais les nouvelles Functions n'ont pas été déployées ni testées en production. La compilation complète de l'application et le rendu sur téléphone n'ont pas été effectués. Aucune couverture mondiale exhaustive ni flux automatique pour tous les sports n'est revendiqué. Les disciplines non couvertes nécessitent des flux réels supplémentaires ou des autorisations/clefs des partenaires. Les archives ne se renouvellent pas automatiquement sans collecteur correspondant.
