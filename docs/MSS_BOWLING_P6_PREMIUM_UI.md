# MSS Bowling P6 Premium UI — 28/12/2026
Base exacte Darts-Counter-V7(16).zip SHA-256 97cc906d556bb1f4e67b34971fe131f7560ec644bdda0ceeafd620dbdbfe1a4d. ZIP différentiel à extraire à la racine du dépôt. Aucun push/déploiement.

## Modifications
- ProfileAvatar MSS inchangé, encapsulé dans un médaillon de rapport largeur/hauteur fixes et flex 0 0 : seule l'identité peut se contracter, plus de règle de flex large sur l'avatar du joueur actif.
- Header graphique original BOWLING CLASSIQUE / 10 QUILLES et BOWLING CLASSIC / TEN-PIN, deux WebP 1200×230, proportions conservées en Play/rapport. Le résolveur de l'historique choisit ce ticker uniquement pour bowling_tenpin (fallback sport), pas pour Bowling Darts. Le ticker du sport et les autres modes restent intacts.
- Keypad numérique dans la charte scoring MSS (simple, zéro orange, spare cyan, strike vert, faute rouge), ligne de 3 actions de même largeur, libellé FAUTE/FOUL, annulation et état de sauvegarde. Commandes identiques à P5, pas de modification des règles ou de la persistance.
- GameplayLayout existant, slots joueur actif, liste/scoreboard et toolbar : 4 commandes STATS CLASSEMENT TABLEAUX LOGS. RulesModal native à entête fixe, fermeture/Échap, gestion du focus et clavier de scoring désactivé pendant le panneau. Le bouton TABLEAUX remplace le JOUEURS redondant en portrait; en paysage le tableau des joueurs reste dans la colonne gauche. Données de l'évaluation moteur, classement provisoire sur scores confirmés et rangs partagés, score cumulé des équipes, journal chronologique avec symboles X / F, frame et numéro de lancer. Rapport final réutilise les vues.
- Styles strictement Ten-pin; X01, GameplayLayout, History V4, codec, moteur, routes, monétisation inchangés.

## Vérifications réellement effectuées
Node 24 : P3 (7 groupes, 5 000 parties), P4.2, P4.3, P5, P6 (journal / faute / undo / dixième frame / bonus / égalité / classement équipe / contrat des commandes / séparation artwork Darts), monétisation RC PASS. Syntaxe TSX/TS contrôlée avec Babel de Playwright. Images WebP inspectées et résolutions vérifiées. Typecheck bloqué par absence de node_modules/typescript. Build garde-fous existants OK puis Vite absent. Test CSS navigateur tenté mais binaire Chromium manquant; aucun rendu navigateur/appareil réel validé. Historique P5 préservé byte à byte côté persistance/moteur, tests de reprise P5 réussis, pas de test IndexedDB réel.

## Test manuel après extraction
1. Ouvrir Bowling > Ten-pin, lancer un duel. Vérifier cercle avatar, header, BackDot/Awena, les 3 touches X/STRIKE, / SPARE et F/FAUTE réparties sur toute la largeur. 0 et FAUTE valent zéro mais seul FAUTE annote F. Les touches impossibles restent interdites.
2. Saisir X, 7+3, F, puis annuler. Ouvrir successivement les 4 panneaux, refermer, constater que le score est identique. Faire de même avec 4 joueurs / équipes; vérifier les scores cumulés, la frame active et bonus. Les scores provisoires excluent les bonus non acquis.
3. Sortir, reprendre puis terminer une partie. Vérifier historique, scoreboard final, classement et logs. Essayer Bowling Darts : l'apparence et l'artwork d'origine sont inchangés.
4. Contrôler 360×640 et 390×844, tourner en 844×390 et 640×320 : toutes les touches doivent rester accessibles, les panneaux doivent défiler indépendamment, aucun avatar elliptique.
