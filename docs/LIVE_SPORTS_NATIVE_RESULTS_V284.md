# V284 — Résultats natifs et navigation par source

Base GitHub : 4fe38570727b7d81cf4dd0ee87715f10371ac4dd (V283). Ce correctif n'ajoute pas de fournisseur non vérifié.

- Les articles PDC ne sont plus produits comme des résultats ; les anciennes entrées pdc-result-* sont exclues par le filtre partagé.
- Aucun événement de calendrier ni titre d'article ne remplace un match dans Accueil/Résultats. Les scores complets utilisent la fiche de match MSS existante.
- Depuis Sources, RÉSULTATS MSS ouvre la recherche interne préfiltrée, pour toutes les disciplines déjà prises en charge. SITE reste secondaire.
- La recherche darts interroge aussi les collecteurs publics existants sur la première page, en parallèle des partenaires et archives. Les résultats trouvés sont archivés si R2 est configuré. Les recherches génériques par source relancent la collecte existante.
- OpenFootball et TheSportsDB ne sont plus bloqués par la présence d'un autre fournisseur ; TheSportsDB requiert toujours une clé et valide le sport exact.
- L'état affiché et les caches sont contrôlés par discipline ; le client demande la révision 284.

Limites : couverture mondiale exhaustive non acquise ; les accords DartUP/DartConnect et flux fédéraux autorisés restent nécessaires. Les disciplines sans collecteur ni données R2 restent vides. Pas de changement des secrets ni de déploiement. Compiler, lancer les tests existants et contrôler les vraies réponses Cloudflare avant fusion.
