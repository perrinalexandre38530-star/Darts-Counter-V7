# Contrôles
Scripts observés dans package.json : `npm run typecheck`, `npm run build`, `npm run test:regressions`, `npm run test:x01v3`, `npm run test:x01-pro`, `npm run test:history-integrity`, `npm run test:sync`, `npm run test:auto`.
Avant modification : identifier environnement et baseline. Après : tests ciblés puis typecheck/build selon impact, QA responsive et parcours réel si nécessaire. Pour release, consulter `docs/AUTOMATED-TESTS.md` ; les tests live nécessitent un environnement autorisé, de préférence staging. Ne pas exécuter de déploiement ni test live sur production sans accord.
P1 documentaire : contrôler chemins, absence de collision, intégrité ZIP et références locales ; compilation non requise, non exécutée. Ne jamais présenter ce contrôle comme un test applicatif.
