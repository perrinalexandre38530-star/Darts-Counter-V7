# MSS Bowling P9 — Isolation sport, accueil, Agenda
Référence exclusive : Darts-Counter-V7(23).zip, SHA-256 e111434329e4c0a266c3844f1251771404a4758cb5e83f3a20374ecb63ed295a. Copie isolée; aucun push/déploiement.

## Livraison
- Accueil Bowling : grille de six vrais raccourcis H/V, avatar et KPI par profil, reprise avec nombre local de parties en cours, deux emplacements publicitaires historiques conservés. Le scroll est un repli pour les écrans très petits ou des publicités plus hautes; aucun contenu important n'est tronqué intentionnellement.
- Jeux : exactement un moteur jouable (Ten-pin), configurateurs rapide/arcade P4–P8 conservés. Favori réel calculé à partir des parties terminées de ce profil et présenté avec MssFavoriteCard Darts. Aucune carte factice ou variante lancée par défaut.
- Historique V4 réutilisé : initialisation En cours/Terminées, filtre explicite isTenpinRecord, exclusion des compétitions non disponibles, imports de fichier locaux (boîte Importées uniquement Bowling, sans lecture cloud) ; export et sauvegarde globale conservés; envoi direct à un ami masqué uniquement en Bowling. Pas de modification du moteur, des écritures/checkpoints ou des écrans play/report P8.
- Stats : centre à trois cartes StatsShellCard, en-tête sportif avec recadrage de l'image d'origine centré, logo existant et BackDot ancré à gauche. Aucun changement dans les graphiques et rapports P8.
- Compétitions et entraînement : état d'indisponibilité explicite et non interactif, route de compétition Bowling protégée contre les écrans de Darts. Aucune simulation ou fausse compétition; P12 doit les implémenter.
- Profils : galerie avatars/logos accessible à tous; collection et notifications de déblocage uniquement Darts; carte amis et promotion Dartsets retirées de Bowling. Promotion contextuelle : avatars, logos, thèmes; pas de modification des produits achetables, entitlements, consentements, AdSense, AdMob ni du pipeline de fin de partie.
- Agenda : réutilisation exacte des pictos GameSelect via un composant commun, accent du catalogue (Bowling #48D9FF, Axe #FFAA57), déjà disponibles dans le catalogue V23, maintenant affichés sous forme de pictos lisibles; alias organisations et intitulé localisé. La planification d'une activité n'active pas un moteur.

## P10 à P15 — plan préparatoire, aucun mode futur activé
| Phase | Développement | Conditions avant activation |
|---|---|---|
| P10 | No Tap 9 et No Tap 8. Option de règle versionnée, tickers FR/EN par mode, configureur identique à Ten-pin. | Moteur scorant une frame convertie sans inventer des quilles réellement tombées, bonus 10e, undo/checkpoint, reprise et stats différenciées, test de non-régression Ten-pin. |
| P11 | Baker (rotation officielle paramétrable par équipe) / Handicap (moyenne de référence et formule configurées avant partie). Tickers dédiés. | Classement scratch/handicap distingué, validation nombre de joueurs/ordre et 10e, persistence et résultats adaptés, aucun mélange de records. |
| P12 | Compétitions locales Bowling : ligue/championnat et tournoi, équipes, planning et matches, reprise avec lien matchId. | Pas de route Darts par défaut; création, classement, tie-break documenté, simulation explicitement séparée, reprise et validation par History V4. |
| P13 | Centre de statistiques Bowling : X01-style paginé, historique, profils, records, comparaisons par variante et équipe. | Agrégats uniquement réels, distinction scratch/handicap et Ten-pin/Darts Bowling, données absentes affichées comme telles. |
| P14 | Entraînement Bowling et défis progressifs, tickers FR/EN. | Moteurs/règles et objectifs explicitement définis, données et records séparés, pages de menu reliées seulement aux exercices réellement jouables. |
| P15 | Audit global Bowling/Axe et responsive, parcours, persistence, traductions, monétisation. | Tests appareil vertical/horizontal, tablette/TV, sauvegarde et reprise avec changement de compte, compétition, export/import, aucune régression Darts. Axe moteur à planifier séparément. |

## Vérifications réellement effectuées
- P1/P2, P3 (dont 5 000 parties vs oracle), P4.2, P4.3, P5, P6, P6.1, P7, P8, P9 : PASS (Node 24).
- test-monetization-regression : PASS. test-multisport-agenda-v1 : 12/12 après adaptation de l'ancien test de catalogue (V23 non modifié : 11/12, son assertion cherchait une ancienne table littérale au lieu de sportCatalog).
- Agenda V274, V273 et identités V281 : PASS; test-live-personal-agenda-route-v281 : non exécutable sans TypeScript.
- Syntaxe TS/TSX Babel : 13 fichiers PASS.
- Navigation-performance : échec préexistant identique sur V23 intact (assertion sécurité de traduction FR), autres gardes OK.
- Typecheck : non exécutable (node_modules/typescript absent). Build : gardes préliminaires OK puis Vite absent. Aucun navigateur Chromium local utilisable; responsive contrôlé statiquement, pas de test visuel réel H/V ni de test IndexedDB sur appareil. Aucun changement des sources gameplay/moteur/persistence P8.
