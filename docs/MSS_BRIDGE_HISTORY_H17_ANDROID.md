# H17 — Extension par preuves réelles / reconstruction Android
Base : Darts-Counter-V7(15).zip, H16 intégralement présent.
H17 ne change ni le pilote Java H16 ni son protocole H8, ni le stockage. Compteur de fléchettes reste le seul connecteur automatique validé. DartCounter, DartsMind, Dartz, Darts Scorer 180 exigent une partie terminée réelle de référence avant activation. Il n'y a pas de rétro-ingénierie des bases privées.

## Reconstruire le pilote sur PC Windows
1. Extraire le patch à la racine du dépôt en conservant les chemins. Enregistrer tout lot Android déjà en cours avant mise à jour. Ne pas désinstaller ni effacer les données du pilote.
2. Téléphone : Options développeur, Débogage USB actif, câble USB données, autoriser le PC. Android SDK, JDK et dépendances npm nécessaires.
3. Depuis PowerShell à la racine du projet :
```powershell
adb devices
npm ci
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\install-history-pilot-h3.ps1
```
npm ci seulement si les dépendances manquent ou le lockfile a changé. Le script détecte ADB, exige un appareil autorisé (ou -Serial), lance le build web, cap sync, Gradle debug et adb install -r, puis vérifie la présence du package com.multisportsscoring.app.historypilot. Pas de désinstallation ni effacement. Le changement de signature Android, s'il existe, entraîne un échec plutôt qu'une perte de données.
4. Si plusieurs appareils : `powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\install-history-pilot-h3.ps1 -Serial SERIAL_ADB`.
5. Ouvrir MSS Bridge History (pilote), pas la version publique. Réglages Android > Accessibilité > Applications installées : autoriser MSS Bridge History. Match Connect > Applications : vérifier que Compteur de fléchettes est détecté et affiche H16. Les anciens checkpoints H8 restent compatibles.
6. Match Connect > Fichiers > Test de fonctionnement local : attendu 7/7. Puis Applications > Express > 1 partie nouvelle. Après validation, Fichiers > Dernier scan : bilan. Pour le détail, choisir une partie dans Parties > Récupérer stats ou stats + impacts.
7. Si besoin, logs locaux : `adb logcat -s MssHistoryBridge`. Ne partager que les lignes utiles après vérification.

## Préparer une autre application (une partie terminée à la fois)
1. Jouer une vraie partie X01 courte à deux joueurs dans l'application souhaitée si son historique est vide. Afficher la liste des parties terminées.
2. Relever son identifiant package depuis son URL Google Play (paramètre id), ou sur le PC :
```powershell
adb shell pm list packages | findstr /I darts
```
Sélectionner le package exact. La commande ne copie aucun historique.
3. Lancer la collecte, en remplaçant PACKAGE_EXACT (ne pas utiliser le texte tel quel) :
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\capture-history-adapter-h17.ps1 -Package PACKAGE_EXACT
```
Le script exige une confirmation, un appareil autorisé, et la présence du package. Suivre les invites : histoire, résultat de la même partie, puis pages stats / impacts. 8 écrans max ; les XML contenant du texte de mot de passe ou d'autres applications sont filtrés, les fichiers temporaires nettoyés en fin de capture (avertissement en cas de déconnexion). Le script ne lit pas la base privée. Le dossier Documents/MSS-Adapter-Samples contient les XML sélectionnés. Vérifier les résultats ; des noms et scores personnels peuvent y figurer volontairement. En cas d'échec, recommencer dans un dossier neuf.
4. Dans MSS : Match Connect > Fichiers > Tester une autre application > Lot XML de l'assistant Android. Choisir les fichiers de la même partie (01-history.xml, 02-result.xml, etc.). Tout le lot est vérifié avant chargement : même package, historique et résultat obligatoires.
5. Pour les graphiques non textuels, ajouter les captures d'écran manuellement dans le même diagnostic, avec le rôle Impacts. Vérifier le nom de l'appli, la version et les écrans, cocher la confirmation et créer le diagnostic JSON. Transmettre uniquement si souhaité. Rien n'est importé ou envoyé au Cloud.
6. Un adaptateur sera activé uniquement après tests sur ces preuves, avec identification sans ambiguïté des parties, refus des rapports non reconnus et préservation de l'architecture History V4.

## Tests et état réel
15 suites Node H1/H2/H63/H64/H65-H7/H8/H9/H10/H11/H12/H13/H14/H15/H16/H17. H17 couvre le lot XML par DOM simulé, l'isolation du package, l'exclusion des mots de passe et des nodes système, le refus de l'import comme partie réelle, et les contrats statiques des scripts/écrans. PowerShell, SDK Android, dépendances npm et téléphone indisponibles ici : build, exécution réelle des deux scripts et récupération sur appareil à vérifier.
H1-H16 livrés ; H17 : collecte guidée et import diagnostic par lot livrés, adaptateurs supplémentaires en attente de véritables captures. Pas de compatibilité fictive.
