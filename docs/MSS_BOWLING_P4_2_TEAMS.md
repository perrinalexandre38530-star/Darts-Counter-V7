# Bowling P4.2 — Partie rapide et équipes
Référence exacte : Darts-Counter-V7(6).zip, SHA-256 a1ecae74d59d24667590a8b34d41585c38930c9c63ce545f245ee4c4e50bb83c. Copie ZIP isolée, intervention mss/bowling-p4-2-teams ; aucun push ni déploiement.

## Installation
Extraire à la racine du projet V7(6), en conservant les chemins. Le ZIP est cumulatif par rapport à V7(6) : il récupère App.tsx (P1/P2 + HOTFIX), GameSelect.tsx (HOTFIX), PrecisionSportPage et BowlingQuick (EXPRESS/HOTFIX/P4.2). Les autres fichiers de P1/P2 et le moteur/tests P3 sont déjà présents à l'identique dans V7(6), la documentation moteur manquante est restaurée. Les historiques documentaires actuels sont prolongés, pas remplacés par leurs anciennes versions.

## Parcours
BOWLING → JEUX → PARTIE RAPIDE (ou ARCADE → Ten-pin).
Solo, duel, multi 3–12, équipes 2×2 / 2×3 / 2×4 ; profils locaux et invités, vrais PlayerPagedSelector de X01 et TeamPagedSelector (utilisé dans Darts SuperBull et profils MSS), ProfileAvatar ; sans étoiles ni sets Darts. Équipes locales Bowling ou Darts réutilisées en lecture seule si leur effectif local correspond à la taille choisie ; possibilité de composition manuelle, brassage, ordre modifiable, inversion des équipes. Aucun bot.
Chaque personne joue ses propres dix frames. Passage A1, B1, A2, B2… et bonus de 10e frame avant passage suivant. Scores confirmés individuels et cumulés, scores définitifs et ex æquo, undo y compris après fin. Conservation du format local P4 avec champ teams additif ; reprise sur le même navigateur et appareil. Les anciennes parties P4 restent lisibles. Pas de Baker, handicap, historique global ni synchro cloud à cette phase. Arcade Ten-pin réutilise le moteur rapide ; autres modes restent indisponibles.
CSS portrait/paysage avec zones de score scrollables, commandes compactes, score d'équipe fixe dans le tableau et suivi du joueur courant. Pas de modification des sélecteurs partagés, moteur P3, médias ou réglages de monétisation. Whitelist APK Store inchangée : Web/PWA uniquement.

## Vérification
- node tools/test-bowling-engine-p3.mjs : PASS, 7 groupes, 241 fins légales/90 illégales, 5 000 parties aléatoires oracle indépendant.
- node tools/test-bowling-teams-p4-2.mjs : PASS, 18 parties individuelles complètes en équipes, ordre, bonus, relecture après chaque lancer, sommes, égalités, undo et sauvegarde P4, invalides, contrats UI/navigation statiques.
- node tools/test-precision-sports-p1-p2.mjs : PASS.
- npm run test:monetization : PASS.
- Analyse syntaxique Babel des cinq TS/TSX modifiés : PASS.
- npm run test:navigation-performance : échec préexistant du contrôle LangContext traduction FR ; fichier et test identiques à V7(6), reproduit sur base P3. Les contrôles import statique, lazy pages et marqueur de transition réussissent.
- npm run typecheck : non terminé (node_modules/typescript absent). npm run build : garde-fous précédant Vite réussis, Vite absent. Aucun test de rendu réel ou appareil, déploiement non réalisé.
