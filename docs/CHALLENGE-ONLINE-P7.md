# Challenge Online P7 — exercices historiques

Base : Darts-Counter-V7(19).zip. Patch différentiel, sans modification de TRIPLE IMPACT ni de la configuration des compétitions.

## Déploiement

1. Extraire les fichiers du patch à la racine du dépôt.
2. Appliquer la migration idempotente :
   `npx wrangler d1 execute multisports-challenge --remote --file=./cloudflare/challenge-online-p7.sql`
3. Déployer ensemble l'application et ses fonctions Pages. La migration ajoute uniquement la table des départages par secteur ; aucun ancien score n'est supprimé.

## Sept moteurs supplémentaires

Cible fixe (dont Bull, doubles et triples libres), Horloge, Half-It, Séquence personnalisée, Groupement, JDC, 8 doubles (liste personnalisable et double bonus). Les clés `legacy-v1-…` figent les paramètres qui déterminent le score. Les nouvelles configurations validées utilisent un espace de classement distinct : les records historiques déclarés sont conservés sans être promus artificiellement en résultats validés. Les règles longues doivent rester dans la limite de 180 caractères des codes de partage ; les journaux comprennent au maximum 999 volées. Le double bonus demeure un choix de jeu, comme dans le moteur existant.

Le bouton CHALLENGE ONLINE en fin de partie (ou VALIDER LE DÉFI) ouvre les actions de publication, de validation de réponse et de classement. Le profil doit être lié au compte ONLINE ; une session issue du Centre d'entraînement reste locale tant que sa publication n'est pas demandée. Les anciens flux Challenge et les anciennes catégories restent disponibles. Les nouveaux résultats sont comparables sur le même règlement et les mêmes règles de classement ONLINE. Les doubles et triples libres départagent un nombre de touches égal par la somme des numéros des secteurs, puis selon les critères ONLINE existants. Cette somme est enregistrée pour chaque tentative afin que les classements de période et les défis figés restent cohérents. Elle n'est pas confondue avec la longueur d'une série.

Les résultats recalculés sont fondés sur des impacts déclarés par le joueur ; ils ne constituent pas une preuve matérielle de la réalité des lancers.

## Vérification

`node --experimental-strip-types tools/test-challenge-online-p7.mjs`

Tests sur dix configurations des sept moteurs ; résultats recalculés, journaux incomplets et invalides, règles distinctes, publication D1/R2 simulée, catalogue filtré, authentification, droits, invitations et réponses, doublons, classements de période, départage secteurs avec record ultérieur. Tests de non-régression P3/P4/P5/P6 et des moteurs Arcade / TRIPLE IMPACT.

Restent hors périmètre : architectures multijoueurs pour `architects-duel`, `exact-copy`, `perfect-relay`, `territory-war`, `revenge`. Une vraie comparaison nécessite un contrat d'adversaire ou d'équipe, et non un score individuel artificiel. Le build frontend complet, le rendu sur appareils et le déploiement réel restent à contrôler.
