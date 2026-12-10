# TypeScript

Exécuter `npm run typecheck` pour contrôler l’application, les configurations Vite et les outils TypeScript. `npm run typecheck -- radar` contrôle le sous-projet Scoring Radar avec son propre verrou de dépendances et la génération Wrangler. Les scopes `app`, `vite` et `tools` peuvent aussi être lancés séparément.

Le contrôle compare les diagnostics par fichier, code, message complet et ancrage dans le texte source. Un nouveau diagnostic fait échouer le contrôle. Une occurrence corrigée doit être retirée de la baseline afin que sa réintroduction soit détectée. Un changement de version TypeScript ou de configuration demande une mise à jour explicite de la référence.

Pour voir la totalité des diagnostics, exécuter `npm run typecheck -- app --strict`. Les autres périmètres prennent la même option.

Pour actualiser une baseline après revue, exécuter `npm run typecheck -- app --write-baseline` et examiner le diff JSON avant de proposer sa publication. La fixture `npm run test:typecheck` vérifie les cas positif et négatif, le remplacement d’un diagnostic et la dérive de configuration.

## Compatibilité Windows / Cloud (schéma 4)

Les signatures normalisent les préfixes des checkouts connus (racine locale, racine réelle et ancien checkout `/workspace/Darts-Counter-V7/`). La baseline historique peut contenir ce dernier chemin absolu : un alias exact permet de reconnaître ces occurrences sans réécriture automatique. Le fichier relatif, le code, la ligne source, la colonne et les détails du diagnostic restent obligatoires ; chaque occurrence est consommée une seule fois. Les nouveaux diagnostics et les occurrences réellement résolues restent bloquants. Ne pas régénérer les baselines pour faire disparaître les écarts.
