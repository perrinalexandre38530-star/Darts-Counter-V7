# MSS Bridge History H18 — récupération simple
Base exacte : Darts-Counter-V7(39)(3).zip. Les 7 fichiers du patch H17 fourni sont présents et byte-identiques ; aucun écrasement H17. Les marqueurs et tests H12–H16 sont présents. H18 conserve le protocole de checkpoint H8 et les partitions existantes.

## Parcours
- Match Connect > Récupérer : seule source automatique vérifiée actuellement, Compteur de fléchettes (GameLikeApps), affichée avec l'icône installée.
- Activer l'accessibilité si nécessaire, puis « RÉCUPÉRER 1 PARTIE ». Le clic autorise explicitement la lecture locale de cette session ; pas de case supplémentaire.
- Par défaut : une partie X01 terminée nouvelle avec statistiques classiques. Le pilote tente une seule fois d'ouvrir l'onglet « Tous les jeux » avec son contrôle accessible exact, sous conditions strictes de package, visibilité, position, dimensions, unicité. Si inaccessible, ouvrir l'onglet soi-même. Le libellé de navigation ne doit pas être pris pour un titre de page.
- Laisser la source au premier plan pendant la lecture. Revenir dans MSS après la fin : le lot terminé s'ouvre automatiquement, une seule fois par session, sans sauvegarde implicite. Si le scan est interrompu, le brouillon est conservé et les commandes Voir le lot/Reprendre restent disponibles.
- Vérifier le résultat, puis « ENREGISTRER LA PARTIE ». Pour une partie unique, ouverture directe du détail sauvegardé. « Associer aux profils » permet le rattachement explicite. Historique > Parties externes ; stats externes et statistiques liées aux profils via le pipeline déjà en place. Aucun faux lancer ajouté à History V4.
- Options repliées : Express (résumés), Statistiques, Stats + impacts (si Android le permet), 1 / 10 / 25 / Toutes. Une partie déjà enregistrée peut être enrichie depuis son détail.
- H18 applique le plafond aux lectures détaillées, au lieu de ne le respecter qu'en Express. Un rapport illisible est signalé, sans inventer des stats ; les données partielles restent identifiées. Déjà connues ignorées pour un nouveau scan ; enrichissement ciblé séparé. Les vieux brouillons détaillés non bornés restent non bornés lors de reprise. Les nouveaux enregistrent le plafond dans le checkpoint.
- Android ne permet pas ici de lire l'écran d'une autre application en arrière-plan pendant que tu utilises librement le téléphone. Quitter la source met la lecture en pause. Il faut encore mesurer les gains sur appareil réel.

## Construction Android (Windows)
Extraire à la racine du dépôt en conservant les chemins. Enregistrer d'abord un éventuel lot en cours. Ne désinstaller ni effacer les données du pilote. Brancher le téléphone, débogage USB actif, autoriser le PC.
```powershell
adb devices
npm ci
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\install-history-pilot-h3.ps1
```
npm ci seulement si node_modules absent ou dépendances modifiées. Le script H17 déjà présent compile, synchronise Capacitor, assemble le debug et installe avec adb install -r le package pilote com.multisportsscoring.app.historypilot (ne désinstalle pas la version publique). Vérifier H8 / H18 dans Assistance. En cas de plusieurs appareils, ajouter -Serial SERIAL_ADB.

## Validation
16 suites Node H1/H2/H63/H64/H65-H7/H8/H9/H10/H11/H12/H13/H14/H15/H16/H17/H18 passent. Les cas de 47 parties, dédoublonnage, date historique, ciblage, projection compte/profils, retour de revue et compatibilité des checkpoints sont couverts (contrats Java/React statiques, tests de logique JS). Le build Vite et Gradle/Android, les suites H5B/H6/H62 (TypeScript manquant) et H3 (fixture JSON externe absente) n'ont pas été exécutés jusqu'au bout ici. Pas de téléphone, SDK Android, dépendances npm ou test réel d'accessibilité dans ce workspace.

Test réel prioritaire : scanner une nouvelle X01 avec stats, vérifier date/joueurs/score et statistiques, l'enregistrer, retrouver la partie dans Historique > Parties externes, associer le joueur au profil puis vérifier Stats. Refaire le scan : la partie précédente doit être ignorée. Si les 47 sont déjà importées, jouer une nouvelle partie courte ou compléter une partie existante pour le test, ne pas effacer l'historique.

## Plan après H18
H1–H16 : socle import/lot/reprise, association, projection compte, cloud, stats, impacts, diagnostic livré.
H17 : collecte des exemples pour autres apps, présente dans la base.
H18 : flux court et plafond détaillé, livré ; test Android réel requis.
H19 : corriger les anomalies observées et mesurer le débit sur appareil, notamment accès à l'onglet et exactitude des statistiques. H20 : nouveaux connecteurs uniquement après réception de vrais matchs de référence, un à la fois. Ne pas annoncer de compatibilité non vérifiée.
