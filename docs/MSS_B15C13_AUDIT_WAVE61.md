B15C13 — audit intégral Wave61, référence Darts-Counter-V7(25)(1).zip
100 commandes indépendantes (sous-scripts inclus), 94 réussies, 6 non validées.
4 échecs liés aux tickers absents de l’archive (51 modes sans WebP générique ni paire FR/EN). Les captures PC montrent des fichiers absents du ZIP. Aucun asset fictif ajouté. Les limites 6 MiB / 160 KiB / 800x230 restent actives. Les deux tickers Mexicain sont reconnus et comptés.
2 échecs environnement: esbuild absent. TypeScript global utilisé pour les autres contrôles. Pas de compilation Android ni validation visuelle effectuée.
Le composant Play réellement importé a été corrigé pour Align4, Face Mystère et Green vs Red. Les tests de panneaux et de sauvegarde sont alignés sur le code actif. Aucun changement de moteur, de publicité, de R2 ou de package.json.
Installation: extraire à la racine du projet. Exécuter node tools/audit-wave61-all.mjs. Le rapport JSON contient tous les résultats; code de sortie non nul en cas d’échec. Si 100/100, npm run android:build:debug.
