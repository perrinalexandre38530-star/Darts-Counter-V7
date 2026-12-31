# MSS X01 PRO P11 — audit et livraison V25

## Références et périmètre
- Source exclusive : Darts-Counter-V7(25).zip, SHA-256 `3454256207e336ef8835ed15af26529f2ac4af082c84f6fba446beabc4ed4c7c`.
- Référence visuelle : MSS_x01-501-rapport-pro_2026-12-31-2.pdf, SHA-256 `fc5372b488423fc6b0dc98f7363bb7687ef7a99f537db180c4e7438c4f5fd474`. 8 pages A4, contenu raster ; première page contrôlée visuellement, comparatif, fond sombre, avatars, format et score global. La demande est de réutiliser cette charte et d'étendre le comparatif.
- ZIP différentiel : chemins relatifs à la racine du dépôt. Pas de suppression de fichier, pas de réécriture IndexedDB/History, pas de modification des règles de jeu. Aucun ancien ZIP utilisé pour construire le patch.

## Audit des circuits
| Circuit / fichiers contrôlés | Constat et traitement |
|---|---|
| X01 V3 / Teams : x01LogicV3, x01FlowV3, x01StatsLiveV3, x01StatsMatchV3, x01StatsExportV3, x01TeamReplay | P9 sépare impact et cible, arrête BUST/FINISH et conserve les données déclarées ; replay partagé et vérifié. Régression testée. Pas de migration du moteur de jeu. |
| x01FloatingStats, x01AimedDouble, x01FinishPressure | Les occasions mathématiques par volée ne sont pas des tentatives réelles au double. Sources conservées ; agrégation des cibles réelles mutualisée dans x01AimAggregate. |
| normalizeX01HistoryRecord, x01CanonicalIndexV2, x01CanonicalProjection, x01CanonicalSelectorsV3, cache V2 | Une sélection des observations par profil et partie terminée, dédup par identités d'archive stables et transitives, priorité à la meilleure télémétrie ; moyenne pondérée points/fléchettes, cible visée archivée/validée ou inconnue. Cache versionné pour recalcul. |
| x01MultiAgg, StatsX01Compare, StatsLeaderboardsPage | Évite de compter deux fois les checkouts déjà observés et agrégés ; n'invente plus une tentative depuis un succès/rang ; taux indisponible si le dénominateur est incomplet dans les chemins modifiés. |
| x01ProLongitudinal, panel PRO | Dédup échantillons, agrégation partagée par filtre, distinguo doubles de préparation et de finition ; affichage dans les KPI existants. |
| StatsHub, StatsCenterPlayersPage (deux variantes), Profiles, StatsShell, App, BottomNav | Retrait des répétitions du panneau d'exploits sur les pages généralistes. Carte Darts dédiée Exploits & records, sélecteur de profil, records observés et couverture. Les exploits propres à une partie ou un leg restent dans leurs résumés P10. |
| X01End, x01ProArchiveRecovery, x01ProMatchReport, HistoryPage, challengeResultsExport | Reconstruction à la lecture quand replay complet compatible, rapport comparatif en couleurs, avatars, résultats par set, vrai BO/FT ou inconnu, compléments par leg, rounds et graphiques. Rapport historique existant conservé en secours. |
| x01StatsSource, statsBridge, profileStatsAgg, stats/rebuildStatsFromHistory, stats/computeX01Stats, x01MultiStats, x01DartStats, legacy X01Play | Coexistence de projections anciennes, cache rapide, résumés compacts et statistiques locales ; x01StatsSource partage désormais la déduplication des archives, mais a notamment une moyenne estimée depuis points + AVG3 si fléchettes absentes, et computeX01Stats une moyenne simple (pas de consommateur direct trouvé). Ces flux ne sont pas tous remplacés par l'index canonique : contrôle restant en P12. |
| Training X01, statistiques online, tournois, stats externes et synchronisation | Sources/modes distincts préservés ; pas de certification d'une équivalence complète avec le centre. Pas de modification des configurations ni de la synchronisation. |

## Règles et fiabilité
- Un finish réussi est une réussite démontrée ; une intention de tir non saisie reste inconnue. Un double touché n'implique pas que ce double était visé. Les MISS artificiels ne deviennent pas des impacts. Les anciens totaux disponibles restent consultables ; aucun historique n'est écrasé.
- Ne pas fusionner des parties sur leur score, nom ou horodatage uniquement. Les archives sans identifiant commun stable peuvent rester des doublons non détectables.
- Les moyennes pondérées exactes excluent les observations sans points/fléchettes. Les chemins anciens peuvent afficher des approximations ; l'ancien indicateur canonique avgFinish reste une moyenne des meilleurs checkouts par partie, pas la moyenne de tous les finishes. Les anciens alias checkout ne sont pas tous sémantiquement documentés ; ne pas assimiler CO volées % aux doubles visés %.
- Une équipe a un seul score partagé ; l'intention et les impacts sont attribués au lanceur. Pas de somme des restes individuels pour produire un reste d'équipe.
- PDF : réutilise le canvas sombre et la géométrie A4 sans marge externe. Les tableaux historiques par joueur sont transposés quand l'identification est non ambiguë. Jusqu'à quatre sujets comparés par page/groupe ; sections longues paginées. Les compléments comprennent points, AVG, First 9, score, impacts, checkout, cibles réelles, séries, hold/break, pression, rounds avec reste, journal des volées, évolution AVG3D par leg et radar. Les sections compactes existantes sont conservées. Les résultats par set et compléments nécessitent un replay valide ; formats inconnus affichés sans déduction de BO/FT depuis le score final. Les métriques des équipes non attribuables individuellement peuvent être indisponibles.
- Le PDF enrichi constitue une projection des tableaux ; il ne réplique pas pixel pour pixel chaque onglet ni tous les graphiques de l'écran. Les mêmes avatars et couleurs disponibles sont réutilisés ; un avatar inaccessible garde le fallback existant. Les extensions détaillées se calculent à l'ouverture de l'onglet Rapport ou lors d'un export direct, sans persistance des tableaux volumineux.

## Vérification exécutée
Node 24.24.0, tests autonomes du dépôt :
- `node tools/test-x01-p11-centralization.mjs` : PASS (dédup transitive, moyenne pondérée, format, scores sets, First 9, rounds, radar, archives inconnues, noms homonymes, checkout non dupliqué, longitudinal, canvas simulé).
- `node tools/test-x01-p9-real-double-aim.mjs` : PASS.
- `node tools/test-x01-teams-p1.mjs` : PASS.
- `node tools/test-x01-finish-pressure.mjs` : PASS.
- `node tools/test-x01-p6-rounds-pdf.mjs` : PASS (géométrie PDF réelle via canvas simulé).
- `node tools/test-x01-p7-rounds-remaining.mjs` : PASS (voir script V25 ; restes, BUST, zéro et art).
- `node tools/test-x01-multileg-undo.mjs` : PASS (21 cas).
- `node tools/test-x01-timed-rules.mjs` : PASS (17 scénarios, 752 fins de sets).
- `node tools/test-x01-recovered-compact.mjs` : PASS 6/6.
- P8 records/colors : assertion de présence unique d'un composant échoue (2 contre 1). La V25 originale contient déjà 2 utilisations, résumé cumulé + détail leg P10 ; ces emplacements légitimes sont conservés.
- Canonical core V1 lancé directement : bloqué par résolution ESM de l'import sans extension x01TeamReplay, non une assertion de calcul.
- `npm run test:x01-pro` et `npm run typecheck` : bloqués, package typescript absent. `npm run build` : contrats préalables exécutés avec succès, commande Vite introuvable. Dépendances non fournies dans l'archive et accès au registre non disponible. Aucune certification de compilation complète.
- Pas de test navigateur de l'application V25 modifiée, pas d'export réel sur Firefox/Android/TV. La référence PDF a été inspectée, le moteur canvas testé en simulation seulement. Vérifier performance sur très longues parties, rendu, pagination, avatars et responsive sur appareil réel.

## Suite nécessaire (non livrée)
1. Exécuter typecheck / build / E2E après installation des dépendances sur l'environnement MSS, puis valider PDF sur partie réelle solo/duel/multi/teams.
2. Harmoniser l'ensemble des projections anciennes, y compris online/training/tournois et quick stats : contrats de données et tests de concordance par profil/mode avec l'index canonique, sans changer arbitrairement l'interprétation des archives.
3. Compléter la parité exacte de tous les onglets et graphiques et mesurer les performances des rapports longs ; vérifier les données dépourvues de dénominateur sur toutes les vues héritées.
4. Mettre à jour le contrat source P8 en intégrant les emplacements P10 légitimes et exécuter les suites complètes.
