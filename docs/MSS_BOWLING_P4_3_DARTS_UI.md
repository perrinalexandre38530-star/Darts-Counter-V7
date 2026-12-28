# MSS Bowling / Axe Throwing — P4.3 DARTS UI
Date: 2026-12-28. Patch incrémental, à appliquer à la racine du projet après MSS_BOWLING_P4_2_TEAMS (rebasé sur Darts-Counter-V7(6)).
## Objectif
Supprimer les menus parallèles de P4.2, réutiliser les écrans et composants DARTS sans transférer ses règles métier.
- Games: cartes hub et favoris extraites de Games et partagées par DARTS et les deux nouveaux sports. Tickers MSS JEUX, FAVORIS, TOUS LES JEUX, TRAINING, PARTIE RAPIDE, ARCADE existants. Page de choix Partie rapide/Arcade = GameModeEntryChoice, avec ticker du sport et sans difficulté DARTS. Origine de retour conservée.
- TrainingMenu: même composant de carte (dont image paysage facultative). Les images paysage DARTS contenant des cibles et X01 ne sont volontairement pas affichées dans les autres sports. Sous-menu Academy Guides/Exercices/Gestion.
- StatsShell et TournamentsHome: cartes d'origine extraites et partagées; Home utilise SportHomeWelcomeHeader et ActiveProfileCard existants. Modules non implémentés signalés, aucun appel aux moteurs DARTS.
- BowlingQuick: ConfigTickerHeader, MssClassicConfigFlow (guidée/complète), MssClassicRecap, MssParticipantModeIcon, PlayerPagedSelector, TeamPagedSelector, MssSelectorIconButton d'origine. Participants, ordre de départ et récapitulatif. Scores et persistance P4.2 inchangés. Partie rapide et Arcade utilisent le même moteur Ten-pin à ce stade. Pas de publicité dans la partie.
- Axe Throwing: menus uniquement, moteur non livré.
- Assets absents du ZIP: tickers génériques EN et certaines images de compétitions; fallback textuel dans les nouveaux écrans. Ne pas utiliser des visuels DARTS pour simuler des contenus Bowling. Les références manquantes préexistantes dans d'autres pages ne sont pas corrigées par ce patch.
## Vérification
- test-bowling-engine-p3: PASS, 7 groupes dont 5 000 parties aléatoires contre oracle indépendant; 241 séquences de 10e frame légales, 90 invalides.
- test-bowling-teams-p4-2: PASS, 18 parties individuelles complètes, équipes, ordre, reprise, égalité, annulation.
- test-precision-sports-p1-p2: PASS, catalogue, isolation navigation, WebP et responsive statique.
- test-bowling-darts-ui-p4-3: PASS, contrats de source / composants et assets communs.
- test:monetization: PASS. Guards theme/music et contrats cloud/backup du prébuild: PASS.
- Syntaxe TS/TSX Babel: PASS. Typecheck bloqué (node_modules/typescript absent). Build bloqué (Vite absent). Navigation performance: échec préexistant sur translation DOM FR, identique P4.2. Pas de validation visuelle navigateur sur l'application compilée.
- Installer les dépendances sur l'environnement de développement habituel, compiler et contrôler en portrait/paysage: JEUX → TOUS LES JEUX → Ten-pin → Partie rapide/Arcade → Participants → Ordre → Récapitulatif → Lancer. Vérifier le retour, le sélecteur de sport et la reprise de partie. Vérifier également DARTS avant déploiement.
