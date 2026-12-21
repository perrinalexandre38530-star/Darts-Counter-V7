# MSS Bridge — H6.5 + H7 (base ZIP103)

## Installation
Extraire à la racine du dépôt Darts-Counter-V7 en remplaçant les fichiers portant les mêmes chemins. ZIP différentiel, pas une application complète. H6.3/H6.4 sont déjà dans la référence 103.
- Web : procéder au build et déploiement habituels.
- Android MSS Bridge : reconstruire/installer le pilote avec la procédure existante si l'on souhaite les changements Web embarqués. Aucun changement Java ni permission Android dans ce patch.
- H7 : redéployer la fonction Supabase match-connect (migrations P3/P4/P5/P6 existantes nécessaires). Aucun nouveau secret, fournisseur présumé disponible ou migration. Un connecteur ne devient disponible qu'après configuration partenaire autorisée côté serveur.

## Parcours
1. Match Connect > Mes parties : scan Compteur de fléchettes, choix du lot, validation ; associer les noms aux profils locaux. Le détail de chaque partie importée permet de demander ses statistiques/impacts sans demander tout le lot (H6.4).
2. Historique : parties externes consultables via le bloc dédié ; ces rapports ne sont pas des parties MSS natives, et ne déclenchent pas une reconstruction fictive des volées.
3. Centre de stats > X01 multi > choisir le profil > graphiques > Hits par segment : choisir MSS, MSS + imports, Imports. Les filtres de période, score initial et sortie sont communs ; un filtre variante spécifique exclut les imports dont la variante est inconnue. Si aucun match MSS ne correspond, le graphique des imports peut apparaître quand même. Valeurs et couverture sous le graphique. Les comptes inconnus sont affichés comme tels, et non comme zéro. Radar de précision, classement et référence officielle 501 DO restent natifs.
4. Match Connect > Options > Applications partenaires : actualiser ; seuls les partenaires configurés ou autorisations existantes sont affichés. Autoriser sur le site officiel, consulter l'historique, cocher une ou plusieurs parties de la page, archiver. Le serveur relit la page pour vérifier les IDs sous le compte autorisé, et rejette une sélection devenue introuvable. L'ancien endpoint ne reçoit jamais une demande d'archivage complet à la place de la sélection. Les rapports partenaires restent dans l'archive privée du compte, séparée des stats MSS/Bridge ; le format actuel ne garantit pas la date, les règles ni les secteurs nécessaires à l'intégration. L'export tournoi existant est conservé.

## Limites et validation
L'application Android GameLikeApps Compteur de fléchettes demeure le seul adaptateur de scan historique testé par l'utilisateur. Aucune lecture des bases privées d'autres applications, aucun scan en arrière-plan garanti : la navigation de l'interface source doit rester visible. Les API partenaires doivent être autorisées et configurées ; les autres adaptateurs nécessitent des exemples réels et une validation téléphone par téléphone. Aucun fournisseur partenaire réel ni déploiement testé ici. Les tests de contrat ne remplacent pas le build Vite/Gradle et le test Android.
Tests autonomes : node tools/test-match-connect-history-h65-h7.mjs ; node tools/test-match-connect-history-h63.mjs ; node tools/test-match-connect-history-h64.mjs ; node tools/test-match-connect-p4.ts ; node tools/test-match-connect-p5.ts (Node 24).
