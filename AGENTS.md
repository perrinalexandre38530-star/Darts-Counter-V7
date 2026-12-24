# MSS — Instructions communes aux IA
Lire docs/ai/PROJECT.md, HANDOVER.md et TEST_PROTOCOL.md avant toute modification. Consulter ARCHITECTURE.md, DESIGN_SYSTEM.md et GAME_RULES.md selon la mission. Le code de la référence actuelle et les décisions explicites du propriétaire priment sur les résumés. En cas de conflit, signaler et demander arbitrage.
- Identifier la référence exacte (ZIP ou commit), ne jamais réutiliser un ancien fichier sans comparaison.
- Une mission et une branche par intervention ; pas de push sur main ni de déploiement sans accord.
- Préserver fonctionnalités, données, migrations, traductions, navigation et responsive.
- Ne pas lire ni transmettre secrets, données personnelles, exports de comptes ou clés. Le dépôt GitHub est public : ne pas y publier de contexte confidentiel.
- Inspecter seulement les fichiers utiles, rechercher les composants existants avant d'en créer.
- Exécuter les tests ciblés puis les contrôles appropriés ; distinguer exécuté, réussi, échoué et non exécuté.
- Livrer un ZIP des fichiers créés/modifiés avec chemins relatifs exacts, signaler séparément les suppressions proposées et les conflits.
- Mettre à jour HANDOVER.md, PROGRESS.md et PATCH_HISTORY.md avec les preuves réelles. Ne jamais prétendre qu'un test ou une intégration a réussi sans preuve.
