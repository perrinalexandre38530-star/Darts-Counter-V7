# MSS Bowling — P3 moteur Ten-pin
## Base et intégration
Appliquer le ZIP P3 **après MSS_BOWLING_AXETHROWING_P1_P2.zip**, à la racine du projet. Aucun remplacement de l'architecture SportRouter, aucune modification des écrans, du catalogue, des publicités, de la whitelist Android ou de l'historique existant. Le moteur est prêt à être raccordé lors de P4 ; le jeu reste non lançable dans l'interface actuelle.
Base complète Darts-Counter-V7(2)(1).zip, SHA-256 c2b7a0cd17a227e9ec6c2f7efd64b5310ea72234bd337958d7bb4002e9738bd2. P1/P2 cumulés dans la copie de travail. B15C8 séparé, aucun chemin P3 en conflit. Aucun push ni déploiement.

## Règles couvertes
Ten-pin classique à 10 frames, conformément à la logique de calcul de la règle 2 USBC, [USBC Playing Rules 2025–2026](https://bowl.com/getmedia/64039e31-a0bb-42f1-94cb-81cb3b5fe6e9/USBC_Playing_Rules_2025_2026.pdf#page=11). Pas de revendication de certification, pas d'arbitrage matériel ni de détection automatique. Le moteur prend en entrée les quilles légalement créditées (F vaut zéro). X : strike sur un nouveau rack, / : spare sur le rack en cours, - : zéro, F : faute. Les frames 1–9 se terminent en un strike ou deux lancers. Les bonus attendent les lancers réels suivants. En frame 10, deux lancers bonus sur strike initial, un sur spare ; le rack est reconstitué après le strike initial ou un strike au premier bonus, ou après le spare de la frame 10. Un impact partiel tient compte des quilles restant sur le rack. Aucun bonus additionnel après le troisième lancer. 300 = 12 strikes.
- Solo ou multijoueur : ordre des profils fourni par le configurateur, une frame entière par joueur, bonus de la 10e inclus, puis classement final ; les ex æquo sont conservés sans tie-break synthétique.
- Enregistrements purs : version 1, mode ten-pin, profils {id,name}, événements chronologiques {playerId,roll}. Aucun stockage local ni cloud introduit.
- Annuler retire le dernier lancer validé, recalculant tous les bonus, le joueur actif et le gagnant éventuel depuis le journal. Ce mécanisme reste valable après la fin du jeu.
- Les scores stockés par l'appelant ne sont pas une source de vérité : le journal seul détermine les résultats. Un joueur hors tour, un nombre impossible, un ID dupliqué, une faute non nulle ou une sélection de quille déjà tombée sont rejetés.
- No Tap, Baker, Handicap, plusieurs parties/séries et modes Arcade supplémentaires : hors périmètre P3. Les splits ne sont pas inventés à partir d'un total ; analyse spécifique à venir avec la saisie de cible.

## Contrat API pour P4
Fichier : `src/engine/bowling/bowlingEngine.ts`, sans dépendance React et sans effet de bord.
```ts
let match = createBowlingMatch([
  { id: "p1", name: "Joueur 1" },
  { id: "p2", name: "Joueur 2" }
]);
match = playBowlingRoll(match, { playerId: "p1", roll: {count: 10} });
const view = getBowlingMatchView(match);
match = undoBowlingRoll(match);
const hydrated = restoreBowlingMatch(JSON.parse(JSON.stringify(match)));
```
- `evaluateBowlingGame(rolls)` : projection d'une carte individuelle sans match multijoueur.
- `getBowlingMatchView` : activePlayerId, turn (frame 1–10, livraison 1–3, maxPins, freshRack, standingPins), players (10 frames, stats, confirmedTotal, finalScore), finished, winnerIds. Les valeurs inconnues valent null, pas zéro.
- `frames[i].complete` représente la fin des lancers de la frame ; `score/cumulative` peuvent rester null si un bonus manque. `confirmedTotal` est le cumul des frames effectivement résolues dans l'ordre. `finalScore` seulement quand complet.
- `roll.count` représente les nouvelles quilles tombées, pas le cumul du rack. Saisie clavier : count. Saisie cible : count et knockedPins = identités nouvellement tombées. Le moteur garde les quilles encore debout quand elles sont connues. Après un premier lancer uniquement numérique et partiel, standingPins=null ; P4 doit conserver la saisie numérique pour le reste de ce rack (ou annuler et resaisir le lancer avec identités exactes). Aucun état physique supposé.
- `stats.strikes` inclut les bonus de la 10e sur rack neuf, `strikeFrames/spareFrames/openFrames` classent uniquement les dix frames, `bonusRolls` compte les lancers supplémentaires. `strikeOpportunities` = lancers sur rack neuf, hors second lancer même si le premier a fait 0. `creditedPinfall` = somme des quilles légales, distinct du score avec bonus. Les stats spécifiques profil/match seront persistées en P7.
- Erreurs `BowlingRuleError.code` stables pour messages localisés, pas de mutations de l'état précédent. Pas d'horloge ni de valeurs aléatoires dans le moteur. Les noms identiques sont autorisés, les identifiants doivent être distincts.

## Validation réelle
`node tools/test-bowling-engine-p3.mjs` (Node 24) : 7 groupes OK, parties de référence 0/90/150/167/300, cumuls de strikes/spares, 241 fins de 10e légales et 90 racks invalides, 5 000 parties aléatoires déterministes vérifiées contre un calcul indépendant, fautes, identités exactes/partielles, ordre de 3 joueurs, égalités, restitution JSON, annulation et refus de données invalides.
`node tools/test-precision-sports-p1-p2.mjs` : PASS, garde-fous du catalogue et menus.
`npm run typecheck` : bloqué par TypeScript absent (exit 1).
`npm run build` : gardes Theme Catalog 110/110, Backup V169, Personal Cloud V148, Stats/History/Backup W9 et Cloud Startup V148 OK ; Vite absent (exit 127).
Le rendu Web/téléphone/TV et APK n'a pas été testé. Aucun lancement du moteur depuis Home avant P4.
