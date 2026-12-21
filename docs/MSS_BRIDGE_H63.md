# MSS Match Connect — H6.3 / V7(101)
Patch cumulatif sur la base ZIP101 fournie (H6.2 déjà présent). Fichiers modifiés/créés uniquement.

## Installation
1. Extraire à la racine du dépôt, remplacer les fichiers listés.
2. Sur Windows, lancer depuis la racine : 
   powershell -ExecutionPolicy Bypass -File .\tools\install-history-pilot-h3.ps1
   Cette commande reconstruit le site puis l'APK Android de test et l'installe via ADB. Ne désinstallez pas l'ancien pilote, afin de préserver ses données.
3. Vérifier H6.3 dans le pilote. Aucun changement de SQL ni de History V4.

## Test sur téléphone
- Si un lot H6.2 est présent, le valider d'abord (un ancien lot ne peut pas être repris en H6.3).
- Match Connect > Applications > Compteur de fléchettes > Express > 1 > autoriser > récupérer. Ouvrir Tous les jeux depuis le haut de l'historique si nécessaire. Vérifier 1 nouveau résultat, le valider.
- Refaire en Express / Toutes. Vérifier que la première partie validée n'est pas réimportée. Les cartes connues sont lues en passant mais pas ouvertes.
- Match Connect > Parties > Sélectionner à compléter, cocher une seule partie, Compléter, Statistiques. Vérifier qu'aucune autre partie n'est ouverte pour ses détails. Les rapports standard complets permettent de sortir avant les graphiques.
- Impacts : même chemin, choisir Impacts si disponible (Android 14+), valider les valeurs visuelles proposées.
- Quitter la source pendant un scan après plusieurs rapports. Retourner dans MSS : Scan en pause > Reprendre le scan. Revenir à Tous les jeux si nécessaire. Les rapports déjà terminés dans le brouillon sont conservés et ignorés. Le rapport en cours peut être relu. S'il faut modifier la sélection, valider ou clore le lot avant une nouvelle session.
- Valider uniquement les lignes voulues, ou filtrer par joueur/date. Clore le lot abandonne seulement les données non validées. Les parties validées restent dans l'archive.
- Dans Joueurs, faire les associations explicites, enregistrer. Vérifier Historique > Parties externes et Stats > Stats externes. Les résultats Express comptent pour parties/victoires, pas pour les moyennes ou impacts absents. Aucune fusion globale native ni duplication de History V4 à ce stade.

## Limites
- Navigation écran actif uniquement : pas de scan Android invisible pendant l'utilisation d'une autre application. Le retour peut nécessiter un défilement dans la liste pour retrouver la position. La sélection est limitée à 100 détails par lot.
- Pas de supposition sur la chronologie de la liste : une lecture des cartes demeure nécessaire pour rechercher les nouvelles parties. Pas de temps réel mesuré sur téléphone.
- Tests Node effectués : H1, H2, H6.3 (47 résumés de test, rapport Sam–Jo retranscrit des captures réelles, sélection exacte, fusion sans doublon et agrégation profil externe). Contrats natifs vérifiés statiquement ; pas de build Vite complet, Gradle ou validation instrumentée Android dans cet environnement.
