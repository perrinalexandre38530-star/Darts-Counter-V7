# P8C.3B — Calibration visuelle MSS BRIDGE (pilote)

Le ZIP 122 contient P8C.3A. Ce correctif ajoute des zones visuelles et une vérification des transitions, sans toucher au serveur ni à l'historique officiel.

## Utilisation
1. Sur Android natif, ouvrir PROFILS → MON PROFIL → MATCH CONNECT → MSS BRIDGE. Associer si nécessaire le QR privé, puis charger les noms/BO. Saisir le score de départ et choisir l'application autorisée.
2. Ouvrir CALIBRATION VISUELLE. Choisir une capture de la seule fenêtre de scoring, sans recadrage, dans la même orientation. Les noms doivent correspondre exactement à ceux de la fenêtre (casse/accents normalisés). Définir les six rectangles par deux coins opposés : noms gauche/droite, scores restants gauche/droite, legs gauche/droite. Un rectangle ne doit couvrir qu'une ligne de texte ou un nombre. Activer les six zones.
3. Démarrer la capture autorisée et choisir la fenêtre de scoring dans Android. Deux lectures concordantes sont toujours nécessaires. Une lecture ambiguë, une orientation incompatible ou un nom absent n'est pas acceptée. Une remontée du restant sans nouveau leg, un recul de legs ou un saut de plusieurs legs entre deux lectures stables arrête la session et efface les données. Une correction légitime du scoring peut donc nécessiter un redémarrage manuel.
4. Revenir dans MSS, arrêter et charger les scores (dernière lecture stable valable 15 s, session de 2 min maximum), vérifier puis publier via le relais direct P8C.3A. Le résultat officiel reste séparé.

La calibration et l'image de référence ne sont pas stockées durablement ; elles restent en mémoire de l'interface, le service ne reçoit que les rectangles, les noms attendus et les paramètres de format. Fermer le panneau arrête la capture, efface la calibration et libère l'image. Le mode générique est conservé. Aucune image ni texte OCR brut n'est transmis par le service de capture.

## Limites
Android 14+, X01 legs uniquement, fenêtre autorisée. Un rapport d'aspect incompatible ou des lignes OCR fusionnées peuvent empêcher la lecture. Aucun profil graphique spécifique DartCounter n'a été validé sur appareil réel. Aucun envoi automatique ni capture en arrière-plan sans consentement n'est ajouté. Un arrêt/reprise nécessite un nouveau consentement système. Il faut tester le vrai parcours Android, puis envisager un relais automatique explicitement autorisé et lié à une rencontre.

## Tests
- `node tools/run-ts-regressions.mjs --only tools/test-match-connect-p8c3b.ts` (nécessite esbuild du projet)
- `node tools/test-match-connect-p8c2.mjs` et `node tools/test-match-connect-p8c3-native.mjs`
- Java sans SDK Android : compiler ensemble `MatchBridgeFrame.java`, `MatchBridgeCalibration.java` et `tools/java-tests/MatchBridgeCalibrationTest.java` avec `javac -d <dossier-temporaire>`, puis exécuter `java -cp <dossier-temporaire> com.multisportsscoring.app.MatchBridgeCalibrationTest`.
- Build web puis `npx cap sync android` et compilation native. Aucun changement SQL ou Edge Function.
