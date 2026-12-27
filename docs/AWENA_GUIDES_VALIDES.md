# Awena Academy – intégration des cinq guides validés
Base : archive fournie Darts-Counter-V7(1).zip (rc20). Aucune publication ou modification distante.
## Installation
1. Extraire uniquement le ZIP de patch à la racine du projet (chemins relatifs). Ne pas copier le lot privé dans public/ ou Git.
2. Lancer les validations habituelles avec les dépendances installées (npm run typecheck et npm run build).
3. Dans TRAINING > AWENA ACADEMY > GUIDES PDF > IMPORT LOCAL, sélectionner MSS_AWENA_5_GUIDES_VALIDES.zip **sans le décompresser**. Les cinq documents sont validés puis installés dans une seule transaction IndexedDB. Le lecteur signale le nombre de guides locaux.
4. Le corps du joueur V5, les défis, doubles, programme et suivi sont prioritaires sur de plus anciennes éditions distantes. Le lot est relisible hors connexion sur le même appareil. Répéter l'import sur chaque appareil/origine navigateur ; pas de transfert cloud implicite.
5. Le corps du joueur p.12 : checklist interactive et sauvegarde locale par profil/séance (réintégration de la précédente checklist absente de la référence). Les autres PDF sont intacts et n'introduisent pas de nouvelles fiches de saisie.
6. Pour les autres guides, l'ancien import individuel, le catalogue distant, les liens d'exercices et la possibilité de retirer la copie locale restent inchangés.
## Preuves
- Les cinq PDF fournis sont identiques octet pour octet dans le pack. 52 dérivés WebP pour le lecteur ; 58 entrées ZIP, intégrité CRC vérifiée.
- node --experimental-strip-types tools/test-awena-approved-guides.mjs CHEMIN_DU_LOT : PASS (simulation IndexedDB, adaptateur ZIP local Node en absence de fflate ; tests import réel du lot, atomicité/rejet et isolation remote).
- node --experimental-strip-types tools/test-awena-body-checklist-v4.mjs : PASS (stockage, profil, séance, six ateliers, route).
- node tools/test-awena-private-guides.mjs : PASS (10 guides, 315 pages, 150 numéros, 331 liens).
- node tools/test-awena-remote-guides.mjs : PASS.
- npm run typecheck : non terminé, dépendances TypeScript absentes. Build et test en navigateur/appareil non réalisés.
Aucun fichier PDF/WebP privé dans le patch source ni dépôt public. Publication/centralisation non réalisée et non autorisée par la référence actuelle : le script historique refuse la publication des guides fournis.

## Rebase AWENA — 5 guides validés (27/12/2026)
Référence : Darts-Counter-V7(3).zip, SHA-256 c9e039f46e22201ebf6e8d8167998dc89bf8a8eaa5d41c3dc2043f6dcddf5904. Les 4 documents de la précédente intervention étaient présents, mais les 17 fichiers de code/tests étaient absents ou identiques à leur base antérieure. Réapplication sans conflit. AcademyMssEdition, AcademyTarget, AcademyVisualNotes et academyMssEdition.css de la référence conservés sans modification. Pack privé des 52 pages inchangé. Tests ciblés sur cette référence : import du lot réel (IndexedDB simulé, adaptateur ZIP Node), checklist, catalogue/liens, Worker distant : PASS. Typecheck bloqué par dépendances TypeScript absentes ; build/appareil non vérifiés. Aucun déploiement.
