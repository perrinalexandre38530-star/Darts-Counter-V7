# MSS — Awena Academy P6 : LANCER
Base : Darts-Counter-V7(52).zip. Patch différentiel, à extraire à la racine.

- Guide en 6 étapes : préparation, coude, avant-bras, rythme, stabilité, répétition.
- Interface compacte identique à VISÉE ; accès LANCER depuis APPRENDRE, S’EXERCER, catalogue théorique et bilan PROGRÈS. Cinq boutons sur la barre technique, labels courts.
- Atelier 27 fléchettes (9 volées déclarées, 3 blocs évalués) : coude, fluidité, répétition. Bilan d’auto-évaluation, pas de mesure automatique du mouvement ou du score.
- Trois vues Awena existantes et trois nouveaux schémas SVG sans texte. Miroir sélectif, sans inversion de cible ni de séquence.
- Stockage local par profil : `mss_academy_throw_v1:` et `mss_academy_throw_practice_v1:` ; reprise, 12 dernières séances, erreurs de stockage signalées.
- Aucun changement des images existantes, du moteur de score ou des clés précédentes.

## Tests
`node tools/test-awena-throw-p6.mjs` ; `node tools/test-awena-aim-p5.mjs` ; `node tools/test-awena-grip-p4.mjs` ; `node tools/test-awena-stance-p3.mjs` ; `node tools/test-awena-academy-ui-v195.mjs`.
Tests unitaires, contrats d'intégration et transpilation TS/TSX passés. Build global et rendu réel sur appareil non exécutés.
