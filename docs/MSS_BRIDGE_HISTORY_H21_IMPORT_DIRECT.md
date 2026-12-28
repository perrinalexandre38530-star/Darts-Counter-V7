# H21 — Import direct d'une capture (base V25(3))
La base fournie comprend H19 ; H20 n'a pas été retrouvé. Le pilote de lecture automatique de l'historique est réservé au build Android de test. L'APK public possède déjà un OCR local ML Kit sur image choisie, mais l'archive historique ne proposait pas cette voie. H21 la relie au parcours de validation et de sauvegarde existant. Ne modifie pas les restrictions de distribution du pilote.

## Test concret
1. Dans Compteur de fléchettes, capturer « Tous les jeux » avec une carte terminée entière.
2. MSS > Match Connect > Récupérer > Importer une capture > Choisir une capture.
3. Vérifier la date d'origine, joueurs, sets, legs et scores restants. Si un écran contient plusieurs cartes terminées, choisir une carte ou vérifier tout le lot reconnu. Si OCR échoue, saisir les informations visibles.
4. Facultatif : ouvrir Statistiques, lire une capture du détail de cette même partie ; compléter seulement les valeurs lisibles. Ne pas remplacer la date historique par la date de consultation. Les graphiques d'impacts ne sont pas interprétés par ce parcours.
5. Vérifier le résultat, cocher les parties souhaitées, Enregistrer. Retrouver la partie dans Parties ou Historique > Parties externes.
6. Associer les noms externes aux profils dans Joueurs. Le centre de stats expose les statistiques externes/mixtes déjà existantes. L'archive externe reste distincte de History V4 (aucune volée artificielle).
7. Refaire le même import : pas de doublon. Depuis la fiche de la partie, compléter les statistiques sans recréer la partie.

## Reconstruction Android
Extraire ce ZIP différentiel à la racine du dépôt. Dans PowerShell :
    npm ci
    npm run build
    npx cap sync android
    npx cap open android
Construire et installer avec le même canal et la même signature que l'appareil actuel. Ne pas désinstaller l'application pour éviter de perdre les données locales. L'OCR modifié nécessite un APK reconstruit ; le déploiement web seul ne fournit pas l'extension de coordonnées OCR.

## Vérifications et limites
Le test H21 exploite la transcription des captures réelles Sam–Jo (28.03.2026 20:03, X01 301, Sam vainqueur, Jo reste 29) ; 32 valeurs de statistiques récupérées lorsqu'elles sont toutes présentes. Tests de coordonnées, rejet des cartes incomplètes/en cours, contrôle du rapport, identité et fusion. Tests historiques H1/H2/H63/H64/H65-H7/H8–H19 également passés. La compilation Android/Vite et l'OCR sur l'appareil n'ont pas été exécutés ici. La lecture automatique de 47 matchs et les impacts ne sont pas validés par H21. Pas de nouvelle permission, pas d'accès à la base privée d'une autre application, pas de synchronisation automatique nouvelle.
