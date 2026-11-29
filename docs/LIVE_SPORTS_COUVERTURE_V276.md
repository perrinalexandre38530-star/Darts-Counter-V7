# LIVE SPORTS V276 — Connexion des imports officiels et qualité des scores

Base : Darts-Counter-V7(54).zip. Patch différentiel, sans modification de la version Android.

## Correctifs
- Le flux rapide consulte les imports officiels déjà disponibles dans `LIVE_OFFICIAL_BUCKET` (ou `USER_DATA_BUCKET`) sous `sports-live-official/v1/<sport>/`. Les rencontres et tableaux importés via la route authentifiée existante deviennent visibles dans l'aperçu général, y compris pour des disciplines sans API de scores. Les classements seuls ne génèrent aucun match. Identités isolées par sport, pays, compétition et saison. Un match programmé ne reçoit pas de score ; un direct importé doit être récent (horodatage d'import conservé, pas régénéré à chaque lecture).
- Lecture bornée à 24 fiches par requête et 3 000 résultats/programmations, 500 directs. L'inventaire partiel ou illisible est indiqué. Au-delà, les fiches de compétition restent accessibles par la route dédiée ; la découverte paginée et l'index global restent à réaliser. La liste est ordonnée par clés R2, pas par date. Aucun nouveau fournisseur externe ou accord d'accès n'est ajouté.
- Football : les nuls de TheSportsDB et football-data.org remontent comme scores, y compris 0–0. Les résultats explicitement terminés sans score restent incomplets et ne deviennent pas des programmations. Les rencontres annulées/reportées ne sont pas des scores. Un score de mi-temps ne remplace pas un score final. Pas d'heure arbitraire à midi. La carte affiche « SCORE ÉGAL » plutôt que d'affirmer un nul en cas d'éventuels tirs au but. Les anciens événements de nul sont masqués lorsque le score correspondant est déjà présent dans les données chargées.
- Onglet Sources : diagnostic repliable avec comptage des scores complets/incomplets, directs frais (dont ceux sans score complet), programmations et événements, par provenance déclarée. Il s'agit des lignes chargées, cache compris, et non d'une vérification en temps réel des droits ou de l'exhaustivité. Les articles ne sont pas comptés. Le cache client v18 conserve la lecture v17.
- Les archives centrales existantes continuent de recevoir les données rapides quand USER_DATA_BUCKET est configuré. L'absence de stockage empêche la persistance ; ne pas confondre import R2 de compétition et archive globale.

## Validation locale
`node tools/test-live-score-coverage-v276.mjs` : exécution avec R2 et HTTP simulés, dont appel à la route rapide, isolation sport, imports, dates seules, 0, score absent, direct périmé, statut football et diagnostic.
`node tools/test-live-data-quality-v275.mjs` : régression V275 réussie.
Transpilation syntaxique des 10 fichiers TS/TSX réussie. Pas de build complet, pas de test Android ni de vérification avec les identifiants de production.

## Déploiement
Appliquer à la racine du projet. Redéployer frontend et Pages Functions Cloudflare ensemble. Conserver les bindings et secrets existants, aucun secret dans le ZIP. La collecte DartUP/DartConnect reste conditionnée à un accès autorisé. Les importateurs doivent continuer à envoyer les données authentifiées selon le contrat V270, sans modifier le statut ou les scores artificiellement. Pour étendre réellement la couverture, poursuivre par un inventaire paginé et des connecteurs/licences par discipline, puis contrôler les résultats reçus en production.
