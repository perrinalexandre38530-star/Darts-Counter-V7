# MSS Bridge H8 — reprise et rapports à compléter (ZIP 104)
Patch différentiel. Extraire à la racine du dépôt. H6.5/H7 sont déjà intégrés dans la référence.

## Android
Le pilote natif a changé : reconstruire et installer via le script existant mis à jour, depuis PowerShell à la racine du projet :
```powershell
powershell -ExecutionPolicy Bypass -File .\tools\install-history-pilot-h3.ps1
```
Le script vérifie H8, construit le web, synchronise Capacitor, construit et installe le pilote debug existant. Ne pas désinstaller l'ancien pilote ni effacer ses données. Utiliser le même compte/profil. Les anciens brouillons H6.3 restent compatibles, mais leurs anciennes anomalies n'ont pas la nouvelle liste précise de cartes rejetées.
Aucun changement des permissions, de la source autorisée ou du serveur Supabase.

## Parcours
- Match Connect > Parties : quatre filtres avec compteurs (Toutes ; Stats manquantes ; Rapports/impacts à compléter ; Complets).
- Choisir une partie, sélectionner manuellement un ensemble, ou lancer directement un lot filtré de 100 maximum. Les filtres d'état sont croisés avec le champ joueur/date. Le filtre impacts inclut toute partie dont les stats OU les secteurs restent incomplets ; il sélectionne automatiquement le mode stats + impacts sur un Android compatible.
- Le scan en pause conserve son point de reprise après validation des résultats disponibles. Le lot de validation n'affiche plus les résultats déjà enregistrés sans enrichissement ; une reprise poursuit le checkpoint (aucun rapport enregistré dans le checkpoint ne sera rouvert). Si une carte de ce checkpoint n'avait été lue qu'en résumé pendant un scan détaillé, elle reste à traiter.
- Si l'application source s'ouvre sur une page Statistiques reconnue au redémarrage du scan, le pilote peut utiliser son bouton Retour identifié pour rejoindre l'historique. Aucun geste sur un autre écran ou une autre application.
- Après deux échecs sur une carte, celle-ci reste ignorée pendant la reprise du même checkpoint ; elle peut être retentée explicitement dans un nouveau lot.
- Les anomalies restent consultables et exportables dans Assistance. Le mode visible Android reste nécessaire ; aucune promesse de scan en arrière-plan.
- Les rapports incomplets restent identifiés par les champs disponibles : les secteurs inconnus ne deviennent pas des zéros. Les statistiques natives et History V4 restent inchangés.

## Vérification
Tests autonomes (Node 24) : node tools/test-match-connect-history-h8.mjs et suites H1/H2/H6.3/H6.4/H6.5-H7. Vérifications Java et UI statiques uniquement : appareil Android, build complet Vite/Gradle et vitesse réelle à vérifier.
