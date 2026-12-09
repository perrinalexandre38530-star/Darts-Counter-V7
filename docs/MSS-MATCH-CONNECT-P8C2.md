# MSS MATCH CONNECT — P8C.2 · capture périodique Android (pilote)

Référence : ZIP 115. Le build web et cap sync ont réussi chez l'organisateur avant ce patch. P8C (sélection volontaire d'une image) est conservé.

## Installation et vérification

Intégrer les fichiers aux chemins d'origine. Pas de SQL, secret, Edge Function ni changement serveur. Exécuter `npm run build`, **seulement en cas de réussite** `npx cap sync android`, puis le pipeline Gradle Android habituel (APK debug pour essai). Tester le nouvel APK sur Android 14+ ; une publication web seule ne déploie pas le service natif. Vérifier la notification et les déclarations Play Console (service de premier plan mediaProjection, politique de données) avant diffusion.

## Utilisation

1. Vérifier que l'application source autorise la capture et le traitement de ses scores. Ne pas utiliser cette fonction sur une application qui l'interdit, ni sur un écran protégé. Ouvrir un match X01 en legs et disposer d'un QR invité valide.
2. MSS Android > Profils > Mon profil > MSS MATCH CONNECT > MSS BRIDGE Android > MSS BRIDGE AUTO. Activer les notifications MSS si nécessaire. Cocher le consentement, lancer la capture, sélectionner exclusivement la fenêtre de scoring dans le dialogue système. Si le système ne propose pas cette sélection, annuler et utiliser la capture ponctuelle. Le service ne sait pas certifier si l'utilisateur a choisi une application ou l'écran entier.
3. Laisser afficher les scores quelques secondes. Le service échantillonne au plus une image toutes les 2,5 s et ne conserve qu'une paire legs/restants explicitement libellée si deux images distinctes concordent. Volées facultatives ; pas de déduction des noms ni du joueur actif. Les layouts sans lignes reconnues ne sont pas pris en charge automatiquement. Aucun OCR d'écrans protégés contourné.
4. Revenir rapidement dans MSS et appuyer sur « Arrêter et charger les scores ». Le dernier résultat stable expire après 15 s. Si la session système s'arrête, expire (120 s), si l'utilisateur utilise l'arrêt de la notification, ferme le panneau, ou si les dimensions changent, les données temporaires sont effacées (un changement de dimensions réinitialise la reconnaissance mais ne clôt pas la session). La notification offre l'arrêt immédiat sans récupération des scores. Aucun redémarrage en arrière-plan.
5. Vérifier les noms et leur ordre, le BO, le score de départ et les champs. Confirmer et copier le brouillon. Dans le QR invité, charger le brouillon, contrôler et publier. Le serveur P8B vérifie les droits, la version et le format. Aucune publication automatique ni modification des classements.

## Confidentialité et limites

L'OCR ML Kit est local ; les images sont traitées en mémoire et libérées, le service ne fait ni écriture de fichier ni requête réseau. Il ne conserve que des lignes numériques filtrées, pas le texte OCR brut. Le brouillon final passe par le presse-papiers, comme P8C. Le service pilote n'est pas un adaptateur DartCounter, ne lit pas de comptes externes et ne contourne pas FLAG_SECURE. Les mises à jour successives sont détectées en local mais ne sont pas envoyées automatiquement. Une fenêtre statique peut ne pas générer deux images distinctes ; utiliser alors P8C. Android 14+ et permission de notification requises ; le partage par application dépend de la version système. L'API fournisseur et les droits éditeur restent à obtenir. Avant publication, valider le cycle de vie, les orientations, l'usage mémoire, le partage par application et la précision OCR sur des appareils et captures autorisés.

## Tests

- `node tools/test-match-connect-p8c2.mjs` : contrôles statiques, pas de test MediaProjection réel.
- `javac -d <dossier-temp> android/app/src/main/java/com/multisportsscoring/app/MatchBridgeFrame.java tools/java/MatchBridgeFrameTest.java`, puis `java -cp <dossier-temp> com.multisportsscoring.app.MatchBridgeFrameTest` : parser Java autonome.
- P8A/P8B/P8C : suites de régression existantes, à exécuter avec le runner TypeScript du projet.
- Gradle et appareil réel requis pour valider MediaProjection, ML Kit et Capacitor. Pas de garantie de compatibilité DartCounter sans essais et autorisation.
