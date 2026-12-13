# MSS MATCH CONNECT — P7D SMART

Base : Darts-Counter-V7(64).zip. Patch de trois fichiers de code/test et cette notice. P7C est conservé.

## Utilisation
Dans Tournoi > Administration > Saisie score > Match Connect ou Photo Scan > Rapport de match terminé :
1. Sélectionner l'application et charger une capture du rapport X01 complet en legs.
2. Pour une nouvelle disposition, délimiter au minimum les noms et les scores finaux, puis les statistiques visibles. Lancer l'OCR, corriger les champs et confirmer les identités/le score. Si les noms exacts sont inversés, le bouton d'alignement propose la correction ; les pseudonymes différents exigent une vérification manuelle.
3. Nommer la disposition (ex. portrait Android, statistiques de match) et cliquer sur Mémoriser les zones vérifiées. Cela n'enregistre aucun résultat de match.
4. À la rencontre suivante, choisir la même application et charger une capture. Les modèles de dimensions identiques sont proposés ; si un seul correspond, il est présélectionné. Cliquer Charger les zones du modèle, vérifier la superposition, puis Lire les zones. La validation officielle reste obligatoire.
5. Les modèles peuvent être supprimés depuis Gérer mes modèles locaux.

## Garde-fous et limites
- 40 modèles maximum, uniquement géométrie normalisée, libellé et dimensions. Aucun pixel, nom de joueur, résultat, identifiant de compte ni jeton n'est enregistré par la bibliothèque. Ne pas mettre de données personnelles dans le libellé.
- Stockage local navigateur/appareil ; aucun nouveau SQL, secret ou déploiement Edge. Erreur de quota ou stockage indisponible signalée sans interrompre l'import manuel. Les données existantes ne sont pas effacées automatiquement.
- Dimensions exactes et fournisseur identique requis. Une disposition différente peut avoir les mêmes dimensions : aucune reconnaissance visuelle automatique de l'application, ni garantie de compatibilité. Toujours vérifier la superposition. Un modèle unique est suggéré, jamais appliqué ou publié automatiquement.
- Le rapport fictif de diagnostic ne peut pas être enregistré comme modèle via le bouton dédié ni importé dans une rencontre.
- Le premier chargement de Tesseract web peut nécessiter Internet. Aucun nouveau connecteur partenaire ni publication LIVE automatique.

## Vérification
`node tools/run-ts-regressions.mjs --only tools/test-match-connect-report-templates.ts`

Tests locaux exécutés via transpilation TypeScript puis Node : P7D, rapport terminé P7C, P7B et diagnostic P8C.3C. Contrôle TypeScript strict du moteur P7D réussi. Pas de compilation Vite complète ni d'essai navigateur/réelle capture dans cet environnement.

Test final conseillé : deux rapports réels du même écran DartCounter, enregistrer le premier modèle, recharger le second et vérifier les valeurs, l'ordre des adversaires et le transfert au tournoi. Vérifier également qu'un écran de dimensions différentes n'est pas proposé comme compatible.
