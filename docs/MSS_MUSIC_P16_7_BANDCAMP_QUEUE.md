# MSS Music P16.7 — Bandcamp
Base : Darts-Counter-V7(8).zip, P16.6.

## Installation
Extraire à la racine du projet en conservant les chemins. Aucun changement de relais, de configuration Cloudflare ni de dépendance. Recompiler (`npm run build`) et déployer normalement.

## Fonctionnement
- Depuis la collection, pendant une session de lecture Bandcamp, ajouter un titre en fin de file (+), le placer juste après le morceau courant (↥), ou ajouter tous les titres de la sélection.
- Dans le centre de contrôle, déplier « File d’attente » : six titres à venir par page, déplacement haut/bas, retrait et lecture immédiate. Lire immédiatement un titre saute les titres intermédiaires ; ils restent dans l’historique de la file et peuvent être rejoués avec Précédent. Les modifications de la file ne rechargent pas le flux actif. En mode aléatoire, désactiver le mélange remet les titres restants dans l’ordre de référence (ordre manuel lorsqu’il n’était pas mélangé).
- Media Session (si prise en charge par le navigateur) : artiste/titre/album, lecture/pause, précédent/suivant, arrêt, recherche temporelle si le flux le permet. L’OS décide des commandes effectivement affichées. Aucune URL signée ni pochette authentifiée transmise aux métadonnées système. Les pochettes MSS sont inchangées.
- Arrêt/déconnexion : libération des commandes système et de la file. Aucune sauvegarde de la file, des identifiants ou du mot de passe n'est ajoutée.

## Vérification
`node tools/test-bandcamp-queue-p167.mjs` (TypeScript installé via les dépendances du projet), tests P16.5/P16.6, tests connexion/relais/collection P16.3/P16.4 (`node --experimental-strip-types ...` avec Node 22), garde-fou musique, vérification TypeScript ciblée des modules et syntaxe TSX. Tests simulés, pas de compte réel ni build complet. Tester sur Chrome/Android et Firefox : ouvrir un album, jouer, ajouter un autre titre, fermer le panneau, vérifier la lecture et les commandes disponibles, puis se déconnecter. Le verrouillage écran/lecture en arrière-plan dépend du système et du navigateur.
