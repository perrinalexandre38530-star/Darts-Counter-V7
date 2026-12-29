# MSS — Bowling P12 / Axe Throwing P3
Base exclusive : Darts-Counter-V7(2)(4).zip
SHA-256 : a43f649913183d4ac18a7bff274ce7e6e2012112e5677e6297c8dbc0ae017b64

## Bowling / Axe — compétitions locales
- Le hub MSS Compétitions existant est conservé. Créer/Reprendre/Consulter → Ligue ou Tournoi.
- Ligue individuelle 2–16 profils locaux : chaque paire joue une partie, 2/1/0 points, départage différence de score puis score cumulé. Le tournoi individuel utilise 2/4/8/16 inscrits, ordre initial de sélection, élimination directe, égalité = nouvelle partie sur le même duel (ancien match conservé).
- Bowling : Ten-pin, No Tap 9 et No Tap 8. Handicap et Baker restent intégralement jouables hors compétition, non proposés dans le nouveau configurateur individuel. Axe : classique 10 lancers, sans bonus.
- Chaque match est réservé par ID stable dans la compétition avant le checkpoint History V4. Le résultat est dérivé exclusivement de la partie terminée et vérifiée (variante, joueurs, score). Un échec de sauvegarde laisse l'identifiant réservé et le même match peut être relancé sans en créer un second. Retour à la compétition depuis le gameplay. Actualiser réconcilie les scores des parties terminées via History V4.
- Les métadonnées de ligue/tournoi sont locales, séparées par compte et discipline ; les matchs utilisent le pipeline History V4/monétisation existant. Ce module n'est pas encore synchronisé en cloud, ni public, ni compatible équipes, poules ou consolante.

## Axe Throwing
- Mode classique local explicite, non homologué WATL/IATF : 5, 10, 15 ou 20 lancers par joueur, score zone 0 à 6, option 8 uniquement aux deux derniers tours. Rotation fixe un lancer par joueur, 0 = raté, cumul, égalités conservées. Solo, duel, multi (jusqu'à 12), deux équipes de taille égale par alternance A/B selon ordre de sélection. Profils locaux, avatars, invités, ordre modifiable. Pas de bots, pas de modes non fonctionnels.
- GameplayLayout, PlayerPagedSelector, BottomNavIcon via TenpinIconNav, X01PagedContent via TenpinPages, ResponsiveChartBox et couleurs X01 réutilisés. Tickers FR/EN et logo Axe existants, modales avec filigrane de la discipline. Score individuel et total équipes, keypad, annulation du dernier lancer pendant le match, sauvegarde canonique après chaque lancer, résultat, revanche avec ID neuf, historique distinct.
- Stats réelles depuis History V4 : profils, nombre de lancers et bonus filtrés, résumé, série, évolution, répartition des zones, comparaison, records, classement, KPI Home et favoris. Une partie sans résultat n'est pas incluse. Identifiant axe_throwing_local, sport axethrowing distinct de Darts, adaptation codec/backup et exclusion télémétrie Darts.
- La sélection des équipes enregistrées, variantes officielles, podium, calculs avancés, tickers propres à chaque mode et centre d'entraînement restent à développer.

## Validation
- 11 suites historiques Bowling P3–P11 PASS, P1/P2 PASS après actualisation du contrat statique d'activation, P12 PASS (rotation, bonus, équipes, annulation, historique compact aller-retour, égalités, reprise de duel, rondes éliminatoires, ligue et résultat dérivé des trois variantes Bowling).
- Monétisation : test-monetization-regression PASS, publicité finale après persistance, aucune annonce PLAY.
- Dépendances absentes dans le ZIP (Vite/TypeScript), pas de build/typecheck complet ni essai de l'interface en navigateur H/V. CSS et contrats d'intégration seulement. Aucun déploiement.
