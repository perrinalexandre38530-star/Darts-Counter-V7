# H10 — Compétitions et archives Match Connect

Base : Darts-Counter-V7(2).zip. Patch différentiel à extraire à la racine du dépôt.

## Utilisation
- Dans une compétition X01, ouvrir une rencontre dans Administration / résultats, puis Match Connect.
- Compteur de fléchettes · Mes parties : chercher dans mes parties, sélectionner le rapport correspondant, vérifier les noms, la date et le score, puis valider le résultat.
- Seuls les duels compatibles avec le format en legs, le départ, la sortie et le BO sont proposés. Entrée simple à vérifier par l'organisateur ; les formats en sets et le chrono personnalisé ne sont pas pris en charge.
- Si des profils sont associés dans MSS, leurs identifiants priment sur les noms. Les conflits sont exclus. À défaut d'association, seules des correspondances exactes de noms non ambiguës sont proposées.
- La date source est conservée, le résultat est inscrit via le circuit Match Connect existant, avec réservation partagée pour les compétitions publiées et contrôle des doublons.
- Les statistiques déclarées et impacts disponibles s'affichent dans le détail de la rencontre. Aucun impact ni volée non fourni n'est créé. Les statistiques déclarées ne sont pas intégrées automatiquement dans les agrégats officiels de tournoi ; le classement sportif utilise le résultat validé.
- Les statistiques combinées X01 utilisent le rapport original associé au profil et écartent la copie de cette même partie identifiée par son ID d'archive. Les anciens imports sans cette provenance restent soumis à la détection conservatrice préexistante.
- Nouvelle validation de la même source : le rapport de la rencontre peut être actualisé ; le mécanisme historique existant conserve le premier enregistrement canonique.

## Vérification
`node --experimental-strip-types tools/test-match-connect-history-h10.mjs` (Node 24).
Tests métier et contrôle statique du branchement UI. Compilation complète et test réel Android / compétition publiée restant à réaliser.
