# MSS — AWENA ACADEMY P5 — VISÉE
Base : Darts-Counter-V7(50).zip.

Extraire à la racine du projet. Ce patch ajoute VISÉE dans APPRENDRE, le catalogue, S’EXERCER et PROGRÈS. La barre conserve une seule rangée POSTURE / GRIP / VISÉE / CATALOGUE.

- Six leçons, six exercices, six quiz avec validation par étape, voix Awena.
- Atelier : trois blocs de trois volées, 27 fléchettes déclarées ; auto-évaluation du repère visuel, de l’alignement et de la routine. Ce n’est ni un score de précision mesuré, ni une analyse vidéo.
- Reprise et historique local des 12 dernières séances, distinct par profil et par technique. Clés `mss_academy_aim_v1:` et `mss_academy_aim_practice_v1:`. Aucun changement de format ni de clé STANCE/GRIP.
- Quatre vues Awena existantes réutilisées, deux nouveaux schémas SVG (œil directeur et zone visée). Les images avec numéros de cible et les schémas ne sont pas retournés. La vue de routine sans cible s’adapte en miroir au choix gaucher. Aucun fichier image précédent modifié.
- Pas de texte de crédit sous les images. Les exercices et quiz restent des sous-vues, les commandes conservent les icônes et couleurs P4B/P4C.

Contrôles exécutés : `node tools/test-awena-aim-p5.mjs`, `node tools/test-awena-grip-p4.mjs`, `node tools/test-awena-stance-p3.mjs`, `node tools/test-awena-academy-ui-v195.mjs`. Ces tests vérifient le modèle de séances, les actifs, les points d’entrée et la syntaxe TS/TSX, pas le rendu React complet. Build et vérification sur appareil à effectuer dans le projet installé.
