# LIVE SPORTS — V275 · qualité des flux et cartes compactes

Base : Darts-Counter-V7(46).zip (application 1.0.0-rc18).
Patch différentiel : uniquement les fichiers créés/modifiés.

## Changements
- Les titres d'actualité RSS / IA ne génèrent plus de matchs, de résultats ou de dates de rencontre. Les articles restent dans Actus et les balises HTML sont nettoyées.
- Les anciens enregistrements `intel-event-*` et `intel-result-*` sont exclus à la lecture des caches et des archives centrales. Les données réelles restent conservées. Le cache client passe à v17 (lecture des caches précédents avec filtrage).
- Le LIVE chiffré nécessite un horodatage récent (10 minutes maximum, rafraîchissement demandé toutes les 60 secondes en vue Direct). Les événements de tournoi ne sont pas comptés comme des matchs.
- Cartes compactes à deux lignes, regroupement par compétition, détails dépliables au clic, scores manquants distincts de zéro. Les statistiques de fléchettes sont affichées uniquement si le fournisseur les fournit. Recherche avancée et diagnostic des sources repliables.
- Normalisation DartsAPI : récupération du score d'un joueur dans les autres objets joueurs de la même rencontre, par identité/nom, lorsque winner/loser n'ont pas de score.
- Archive et calendrier utilisent les collecteurs structurés au lieu de déduire des dates et des scores des articles. Les flux rapides des autres disciplines sont désormais archivés sur R2 lorsque le binding est disponible.

## Vérification
`node tools/test-live-data-quality-v275.mjs` : tests de nettoyage HTML, filtrage des articles, fraîcheur, zéro vs score absent.
Transpilation syntaxique des six fichiers TypeScript/TSX modifiés/créés vérifiée. Le module de qualité passe un contrôle TypeScript strict isolé.
Build complet, rendu Android réel, accès aux secrets/API et déploiement Cloudflare non vérifiés dans cet environnement.

## Déploiement et limites
Appliquer les fichiers à la racine du projet puis redéployer ensemble le frontend et les Pages Functions Cloudflare. Le frontend utilise le paramètre de cache v17.
Les archives historiques réelles sont conservées ; les anciens index de compétitions peuvent subsister jusqu'à leur prochain recalcul. Les résultats sans score restent consultables mais ne sont pas comptabilisés comme scores complets.
Les fournisseurs réels et leurs droits ne sont pas modifiés. DartUP/DartConnect nécessitent les accès partenaires configurés. Aucun score n'est inventé. La couverture mondiale reste partielle ; le catalogue des liens n'est pas une preuve de connexion aux scores. Le chantier suivant doit mesurer la couverture fournisseur par fournisseur, vérifier les exports autorisés et intégrer les connecteurs manquants.
