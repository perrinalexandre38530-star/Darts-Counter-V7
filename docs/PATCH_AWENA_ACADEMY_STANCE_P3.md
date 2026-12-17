# AWENA ACADEMY — STANCE P3 : atelier et suivi

Base exacte : `Darts-Counter-V7(37).zip`. Les huit images Awena sont déjà intégrées (dont le trait jaune de 08.webp). Aucun asset ni moteur de scoring modifié. Extraire uniquement ce ZIP à la racine du projet.

## Parcours

- APPRENDRE → STANCE · GUIDE 3D : guide P1/P2 inchangé, avec trois onglets GUIDE 3D / ATELIER / MON BILAN.
- S’EXERCER → STANCE · ATELIER : trois blocs (appuis, équilibre, régularité), 3 volées de 3 fléchettes par bloc. Le joueur déclare chaque volée, puis évalue son ressenti. La cible simple 20 sert de repère, pas de test de précision.
- PROGRÈS → BILAN → STANCE · MON BILAN : dernier bilan, historique et priorité de travail. La narration utilise le moteur vocal Awena existant.
- Le brouillon est enregistré à chaque action ; une séance commencée se reprend au même bloc et nombre de volées. La latéralité est fixée au démarrage de l'atelier. Une séance incomplète ne compte pas dans l'historique. Abandon avec confirmation.
- Le bilan est déclaratif : pas de caméra, de détection de mouvement ni de scoring. Les évaluations 1 à 3 ne sont pas des mesures objectives.

## Données

Nouvelle clé `mss_academy_stance_practice_v1:<profileId>` (ou guest). Stockage local uniquement, borné aux 12 dernières séances terminées et à un brouillon ; échec d'écriture signalé, avec bouton Réessayer. Aucun changement de la clé historique `mss_academy_stance_v1` ni des sauvegardes globales, aucune synchronisation cloud ajoutée.

## Vérification

- `node tools/test-awena-stance-p3.mjs` : PASS. Validation des 9 volées et 3 évaluations, reprise du brouillon, isolation des profils, conservation de P1, stockage défaillant, historique borné, 8 WebP et syntaxe TSX.
- `node tools/test-awena-academy-ui-v195.mjs` : PASS (50 leçons, 146 questions).
- `tsc --noEmit --strict --skipLibCheck --target ES2022 --module ESNext --lib ES2022,DOM src/training/academy/academyStancePractice.ts` : PASS.
- Les tests historiques V167/V168 exigent toujours exactement 40 leçons, alors que V7(37) en contient déjà 50 : échec reproduit sur la base non modifiée. Ces tests n'ont pas été changés.
- Build Vite complet et rendu réel téléphone/TV non exécutés : dépendances du projet non installées dans l'environnement de travail. Vérifier l'ouverture des trois entrées, la reprise après fermeture et les deux orientations sur la branche de test.
