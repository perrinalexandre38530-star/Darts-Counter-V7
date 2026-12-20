# MSS BRIDGE HISTORY H1 — ZIP 81(1), RC20

## Objet

Premier pilote du connecteur GameLikeApps (`com.gamelikeapps.dartsAssistant` / fournisseur MSS `darts_assistant`, pas l'ancien identifiant `compteur_flechettes`). Lecture textuelle de l'interface Android : aucun OCR, aucun accès à la base privée, aucun réseau. Le pilote utilise les actions déterministes de lecture, clic sur les cartes reconnues, défilement et retour. Pas de clic sur suppression, pas de gestes arbitraires. Le service ne collecte rien avant démarrage explicite ; configuration Android limitée au package source et vérification de package à chaque lecture. Le service est déclaré uniquement dans `android/app/src/debug`. Ne pas publier ce pilote sur Google Play avant vérification et approbation applicables.

## Installation du patch

Copier les fichiers à leur chemin relatif, pas à la racine. Aucune migration Supabase. Aucun fichier de sauvegarde ou historique natif MSS modifié. Pas de réactivation de MediaProjection RC20. Les données lues sont des rapports déclaratifs, distincts des comptes authentifiés P5. Le stockage IndexedDB est local, par contexte compte/profil ; ce n'est pas encore une association des joueurs à des IDs MSS. La suppression des données du navigateur/de l'application efface cette archive locale. Export JSON possible, à conserver si nécessaire. L'export portable d'un match compatible permet la saisie tournoi existante, mais les statistiques agrégées supplémentaires restent dans l'archive H1 ; pas de lancers inventés. Le fichier d'export complet est une copie de consultation, pas un format de restauration H1.

## Test web immédiat

PROFILS → profil → MSS MATCH CONNECT → MSS BRIDGE HISTORY. Charger `mss_historique.xml`, puis `mss_stats_2.xml` comme rapport ; lire, vérifier, enregistrer. La même opération ne doit pas créer de doublon. Actualiser le navigateur puis ouvrir le même profil et vérifier les deux lignes. Un lot JSON `mss.history.bridge.v1` peut aussi être chargé. Le rapport détaillé réel correspond à Alex–Sam, pas Sam–Jo ; la date 28.03.2026 19:55 est celle de l'historique (le détail indique 20.12.2026 19:03). Les points et checkout ne figurent pas dans le XML détaillé fourni et ne sont donc pas inventés. Un rapprochement par signature sans carte sélectionnée est refusé si ambigu.

## Test natif séparé, Windows PowerShell

Depuis la racine :

```powershell
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Build web échoué' }
npx cap sync android
if ($LASTEXITCODE -ne 0) { throw 'Sync Android échouée' }
Set-Location android
.\gradlew.bat :app:assembleDebug '-PMSS_APPLICATION_ID=com.multisportsscoring.app.historypilot'
if ($LASTEXITCODE -ne 0) { throw 'Build Android échoué' }
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

L'ID distinct est volontaire pour ne pas remplacer l'installation Play Store de MSS. Ne pas désinstaller l'application originale si Android refuse l'installation ; fournir l'erreur Gradle/ADB. Les réglages de compte et données de l'installation pilote sont indépendants. Cette compilation native n'a pas été exécutée dans notre environnement faute de SDK Android et dépendances complètes. Ne pas utiliser l'AAB de production pour ce test.

Dans le pilote MSS, ouvrir un profil, MSS MATCH CONNECT → MSS BRIDGE HISTORY. Autoriser le service MSS Bridge History dans les paramètres d'accessibilité Android. Revenir dans le pilote, cocher le consentement, cliquer RÉCUPÉRER MES PARTIES. Sur Compteur de fléchettes, afficher Tous les jeux, idéalement depuis le haut de la liste. Une fois la lecture terminée, ou pour l'arrêter, revenir dans le pilote MSS et cliquer ARRÊTER ET CHARGER LE LOT. Vérifier la prévisualisation, puis ENREGISTRER. Désactiver le service dans les paramètres Android après le test si souhaité. Si le système refuse l'autorisation, ne pas contourner ses restrictions ; le test XML reste disponible.

Le pilote s'arrête à 20 rapports détaillés ou 3 minutes, à la sortie de l'application source, ou lorsque la navigation n'est plus reconnue. Les brouillons natifs sont uniquement en mémoire et peuvent être perdus si le processus est arrêté ; enregistrer chaque lot avant le suivant. Lors d'un nouveau lot dans le même contexte de profil, les parties déjà détaillées et archivées sont ignorées par défaut. Cocher « Relire aussi les parties déjà détaillées » pour enrichir un ancien rapport. Les données visibles à l'écran et les tables complètes uniquement sont exploitées. Une partie hors écran, une table coupée, une mise en page différente ou une partie autre que duel X01 terminé peut être ignorée. La date originale vient de la carte d'historique. Une empreinte déterministe de date à la minute, règles, noms et scores sert à la déduplication locale ; deux parties parfaitement identiques à la même minute ne sont pas distinguables sans identifiant source. Ce n'est pas encore un import garanti de tout l'historique.

## Vérifications

`node --experimental-strip-types tools/test-match-connect-history-h1.mjs`

`node tools/test-match-bridge-rc20-disabled.mjs`

Analyse sur les XML réels de l'utilisateur : 2 duels terminés, 1 détail lié, 2 cartes rejetées (inachevée / tronquée). Pour Alex : 26 fléchettes, 34,73 de moyenne, 33,33 First 9, 63 meilleure volée, 11,54 % triples ; pour Sam : 27, 30,56, 27,33, 67, 3,70 %. Aucun taux de checkout inféré à partir du pourcentage de doubles. Contrôles TS stricts des moteurs et syntaxe des interfaces. Tests natifs et de persistance sur l'appareil à faire.
