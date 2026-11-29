# LIVE SPORTS — P11 (base V7(45))

## Installation
Extraire le patch à la racine du projet. Il ne contient que les fichiers modifiés/créés. Déployer conjointement l'application et la fonction Pages `functions/api/sports-live/[[path]].ts`. Aucun nouveau secret, aucune migration R2 et aucune modification du cron ne sont nécessaires.

## Optimisations
- Le navigateur affiche 36 cartes de résultats à la fois (précédent/suivant). Les scores chargés restent disponibles pour les répertoires et les statistiques. La pagination serveur reste distincte de la pagination de l'affichage.
- Les recherches successives annulent les requêtes précédentes, y compris la continuation. Verrou local contre les doubles clics de continuation.
- Les filtres sont normalisés une seule fois par recherche. Les répertoires joueurs et organisations indexent en mémoire les textes normalisés des entrées chargées et mémorisent les filtres/tri.
- Le moteur R2 filtre avant tri, lit jusqu'à quatre objets mensuels simultanément, signale une couverture partielle si un objet est illisible. Le curseur `YYYY/MM.index` cible le mois, et non sa position dans la liste; les anciens curseurs numériques restent lisibles. L'index est relatif aux correspondances du filtre courant. Garder les filtres inchangés pour continuer une recherche.
- Les pages suivantes ne redemandent pas les snapshots partenaires DartConnect/DartUP si leur récupération a déjà été tentée dans cette recherche. Le curseur DartsAPI et les archives continuent indépendamment. Actualiser pour récupérer les derniers snapshots. Les états des partenaires restent ceux de la dernière consultation.
- Les images restent lazy-loaded avec décodage asynchrone dans les cartes modifiées.

## Tests locaux
`node --experimental-strip-types tools/test-live-darts-performance-p11.mjs` (Node 22, TypeScript installé localement ou globalement). Base simulée de 50 000 matchs, filtrage accent-insensible, 50 correspondances exactes en quatre pages, quatre lectures simultanées au maximum, insertion d'un mois plus récent, compatibilité des anciens curseurs, partition illisible, transpilation.

`node tools/test-live-darts-history-p8.mjs` vérifie aussi la poursuite DartsAPI sans nouvel appel partenaire et la reprise des appels sur une nouvelle recherche.

## Limites
Pas de benchmark de production, de compilation complète, ni de test de rendu Android. Le stockage conserve sa limite de 25 000 scores par partition mois/source et la recherche parcourt toujours les partitions R2; l'index local n'est pas un index mondial persistant. Le curseur est stable à l'ajout d'un mois plus récent, pas lors d'une modification simultanée du contenu du même mois. Le navigateur conserve les résultats déjà chargés en mémoire. Les sources non autorisées restent non collectées; aucun résultat réel supplémentaire n'a été importé. Les nouveaux libellés utilisent le moteur de traduction existant avec repli français.
