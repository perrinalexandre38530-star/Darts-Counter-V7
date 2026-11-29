# AWENA P2B / P3 — V7(33)

- Règles détaillées Mexicain et Shove a Penny, priorité sur les anciennes fiches.
- Chaîne : 10 variantes, 67 compteurs, 4 formats, classement et suivi Oui.
- Configuration contextuelle des deux modes et repères de l'audit officiel pour les modes sans configuration détaillée (à la demande, sans gonfler le dictionnaire initial).
- Aucun moteur ni écran de jeu modifié.
- Sources : src/lib/gameEngines/mexicainMariachi.ts, wave61Engine.ts, shoveAPennyTargets.ts, src/lib/challengeChains.ts, src/pages/Wave61SharedConfig.tsx, configurations dédiées.
- Tests isolés : compilation des fiches et moteur de chaînes, 7 assertions, vérification syntaxique. Build global et test réel de dialogue Android non effectués. Les autres variantes et menus restent à auditer ; textes nouveaux en français, traductions non vérifiées.
