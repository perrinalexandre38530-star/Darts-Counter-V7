# État au 23 décembre 2026
P1 : documentation préparée, application au dépôt non vérifiée. P2–P6 : à faire.
Match Bridge H17 : `docs/MSS_BRIDGE_HISTORY_H17_ANDROID.md` présent dans la référence ; validation téléphone et reconstruction Android à effectuer. Le document exige des parties réelles de référence pour les autres connecteurs. Ne pas confondre présence des fichiers et validation fonctionnelle.
Autres chantiers : X01, historique/sync, training, compétitions, organisations, musique et publication Android. Leur état exact reste à auditer par mission ; aucune certification globale.

## X01 CROWD RECAP P2 — V18
P1 présent dans la base fournie (overlay et MP3). P2 enrichit le bilan de transition à partir de la reconstruction X01 existante ; le son survit à la fermeture de l'overlay. Tests ciblés Node v24 OK ; compilation complète et rendu Android/web encore à valider (dépendances absentes).

## X01 CROWD RECAP P3 — V18 cumulatif
Bilan inspiré de X01End : art STATS officiel, avatars, lignes lumineuses, onglets score/performance/finish et détail legs/volées. Intro 70 % du volume local précédent, foule 95 % du volume local au lieu de 65 %. Tests ciblés P2/P3 réussis ; compilation et QA réelle restent à faire.

## X01 CROWD REACTIONS P5 — V20 + P4
Détection de la faisabilité du 9-darter sur chaque impact du troisième round, réutilisation du solveur de sortie. 236 routes réussies vérifiées et cas de rupture de la tentative. Son P4 préservé. Validation sur appareil à faire.

- X01 P6 V22 : détection exploits + statistiques 9-darter, bandeau graphique MSS éphémère, projection historique et profils/centre stats. Tests ciblés P6 et P5 exécutés OK ; compilation et QA réelle en attente (dépendances absentes).

- X01 P7 V22 : 10 images de célébration personnalisées, option ambiance tribune et lecteur aléatoire indépendant, 12 extraits compressés ~1,45 Mo. Tests ciblés P7/P6/P5 et décodage OK ; typecheck et usage réel à vérifier. Future couche darts aléatoire non encore intégrée.

- X01 P8 V22 : remplacement des bandeaux par dix stickers arcade transparents, animation pop/fondu, correction uniquement visuelle. Tests P8/P7/P6/P5 réussis.

- X01 P9 V22 : 22 scores admissibles entre 150 et 180, 16 stickers supplémentaires (dont 150 ordinaire), 26 visuels au total, compteurs automatiques, archivage rétrocompatible. P9/P8/P7/P6/P5 réussis ; compilation complète à vérifier.

- 2026-12-25 — MSS MUSIC P45 V7(2) : correctif de stabilité micro/lecteur Android, détection Music Connect préservée, voix explicite disponible en musique, écoute passive hors musique. Six tests ciblés OK ; compilation globale et validation téléphone non effectuées. Voir docs/MSS_ANDROID_AUDIO_STABILITY_P45_V2.md.

- 2026-12-25 — X01 STADIUM P23 V7(3) : Sweet Caroline réalignée, gain spécifique supprimé, aigus EQ, niveau estimé -15,9 à -26,0 LUFS dans le mix. Test ciblé P7 adapté et réussi ; écoute physique à valider.

## AWENA – 5 guides validés (27/12/2026)
Base exacte : Darts-Counter-V7(1).zip fourni. Réintégration checklist, import groupé local transactionnel, priorité aux éditions validées ; 5 PDF inchangés, pack privé séparé. Tests import simulé, checklist, catalogue et liens PASS ; compilation complète bloquée par dépendances absentes. Pas de publication ni déploiement. Voir [AWENA_GUIDES_VALIDES.md](AWENA_GUIDES_VALIDES.md).

## Rebase AWENA — 5 guides validés (27/12/2026)
Référence : Darts-Counter-V7(3).zip, SHA-256 c9e039f46e22201ebf6e8d8167998dc89bf8a8eaa5d41c3dc2043f6dcddf5904. Les 4 documents de la précédente intervention étaient présents, mais les 17 fichiers de code/tests étaient absents ou identiques à leur base antérieure. Réapplication sans conflit. AcademyMssEdition, AcademyTarget, AcademyVisualNotes et academyMssEdition.css de la référence conservés sans modification. Pack privé des 52 pages inchangé. Tests ciblés sur cette référence : import du lot réel (IndexedDB simulé, adaptateur ZIP Node), checklist, catalogue/liens, Worker distant : PASS. Typecheck bloqué par dépendances TypeScript absentes ; build/appareil non vérifiés. Aucun déploiement.

- 28/12/2026 — Bowling + Axe Throwing P1/P2 : navigation Web/PWA et identité graphique ajoutées, écrans d'accès aux modules futurs ; moteur non lancé. Contrat ciblé PASS ; build/typecheck bloqués faute de dépendances, aucun déploiement.

- 28/12/2026 — P3 Bowling : moteur Ten-pin isolé créé, bonus et dixième frame, journal/undo et multijoueur. 7 groupes de tests PASS (331 cas de 10e frame, 5 000 jeux complets). Raccordement du plateau et configurateur prévu en P4. Compilation complète toujours bloquée par dépendances manquantes.

## 2026-12-28 — MSS BOWLING P4.2 TEAMS
Référence Darts-Counter-V7(6).zip (SHA-256 a1ecae74d59d24667590a8b34d41585c38930c9c63ce545f245ee4c4e50bb83c), réconciliation P1/P2, P3, P4 EXPRESS et P4 HOTFIX NAVIGATION. Copie isolée sans push/déploiement. ZIP différentiel depuis V7(6), chemins complets. PlayerPagedSelector, TeamPagedSelector et ProfileAvatar existants réutilisés ; solo/duel/multi/équipes 2 à 4 joueurs par équipe, composition, brassage, ordre intercalé, scores cumulés, sauvegarde locale compatible P4. Moteur P3 et monétisation inchangés. Tests P3, P4.2, P1/P2, monétisation et syntaxe : PASS ; navigation-performance : échec préexistant traduction FR ; typecheck/Vite bloqués par dépendances absentes. Test applicatif sur appareil, historique global et synchronisation à venir. Voir docs/MSS_BOWLING_P4_2_TEAMS.md.

## 2026-12-28 — BOWLING P4.3 DARTS UI
Patch incrémental après P4.2 TEAMS. Réutilisation des cartes Games/Favoris, Training, StatsShell et Competitions; GameModeEntryChoice et configurateur natif MSS. Navigation spécifique au sport, retour vers l'origine, moteur et sauvegarde Bowling inchangés, Axe Throwing menus seulement. Tests Bowling/Teams/Catalog/UI statique et monétisation PASS; typecheck/build impossibles sans dépendances, échec navigation FR préexistant. Voir docs/MSS_BOWLING_P4_3_DARTS_UI.md.

## 2026-12-28 — BOWLING P5 PLAY/HISTORY/STATS
Base Darts-Counter-V7(12).zip SHA-256 3b6786e022fbf60431e7bdda886ad8ae3178d0ea18d7c8114ca0cb67d06d1af7. UI GameplayLayout partagé X01PlayV3, ten-pin distinct de Bowling Darts, sauvegarde canonique par ID, reprise, rapport 10 frames, cumul équipe, stats par profil et codec compact, sortie par le pipeline de fin existant. Tests P1/P2, P3, P4.2, P4.3, P5 et monétisation PASS; navigation FR en échec préexistant confirmé; typecheck/build bloqués faute de dépendances, navigateur et IndexedDB réel non testés. Voir docs/MSS_BOWLING_P5_PLAY_HISTORY_STATS.md. Aucun déploiement.

## 2026-12-28 — BOWLING P6 PREMIUM UI
Base Darts-Counter-V7(16).zip SHA-256 97cc906d556bb1f4e67b34971fe131f7560ec644bdda0ceeafd620dbdbfe1a4d. Ticker Classic FR/EN 1200×230, médaillon circulaire, keypad palette MSS, trois actions pleine largeur, outils/panneaux live STATS CLASSEMENT TABLEAUX LOGS, rangs et notation moteur; réutilisation GameplayLayout, RulesModal, ProfileAvatar. X01 et persistance P5 inchangés. P3/P4.2/P4.3/P5/P6 et monétisation PASS; syntaxe Babel PASS; typecheck/build bloqués faute de dépendances, Chromium local manquant donc responsive réel à vérifier. Voir docs/MSS_BOWLING_P6_PREMIUM_UI.md. Aucun déploiement.

## 2026-12-28 — BOWLING P7 PREMIUM GAMEPLAY ANALYTICS
Base unique Darts-Counter-V7(19).zip SHA-256 ab6c3169b1bfd17fa45f44ffe8a06d92787be72988225f8d89523b8d364ce70a. Patch différentiel isolé, sans push/déploiement. Carte Shove compacte, résumé Killer, palette X01, tableaux/analytics/lancers groupés, checkpoints par frame et rollback du préfixe complet. Réutilisation des composants graphiques communs sans modifier le code Darts, le moteur, History V4 ou la publicité. P1/P2–P7, monétisation et syntaxe PASS ; typecheck/Vite bloqués faute de dépendances, navigation FR en échec sur chemins non modifiés, rendu H/V et IndexedDB réel non testés. Voir docs/MSS_BOWLING_P7_PREMIUM_GAMEPLAY_ANALYTICS.md.

## 2026-12-28 — BOWLING P8 PREMIUM STATS & RESULTS
Base unique Darts-Counter-V7(21).zip SHA-256 1a4fc46ef929ddea7671ae301c71a618a502159886196cc172ac7f54f8b70541. Panneaux opaques plein écran et filigrane logo existant, pagination X01, onglets BottomNavIcon, comparaison duel/multi, records médaillons, 23 métriques réelles, podium multi sans départage fictif, actions icônes et revanche checkpointée avec nouvel ID. Pas de modification moteur, checkpoint, History V4, X01 ou monétisation. Dix suites ciblées et syntaxe PASS ; typecheck/Vite bloqués par dépendances, navigation FR en échec préexistant, Chromium local manquant (test H/V statique seulement). Voir docs/MSS_BOWLING_P8_PREMIUM_STATS_RESULTS.md.

## 2026-12-28 — BOWLING P9 SPORT ISOLATION / HOME / AGENDA
Base unique Darts-Counter-V7(23).zip SHA-256 e111434329e4c0a266c3844f1251771404a4758cb5e83f3a20374ecb63ed295a. Accueil H/V compact, favoris profil Ten-pin, reprise filtrée, historique local sans inbox cloud Bowling, cartes collection Darts seules, promos contextuelles, pictos Agenda communs avec GameSelect et couleurs existantes, header statistiques centré et BackDot gauche, compétitions non activées. Moteur et checkpoints P8 préservés. P1/P2–P9, monétisation, Agenda 12/12 et 3 tests agenda live PASS; syntaxe 13 fichiers PASS; navigation FR en échec préexistant confirmé; typecheck/build et test route live bloqués par dépendances, H/V réel non vérifié. Plan P10–P15, détails et limites : docs/MSS_BOWLING_P9_SPORT_ISOLATION_HOME_AGENDA.md. Aucun déploiement.

2026-12-28 — Bowling P10 V25 : No Tap 9, No Tap 8, Baker et Handicap implémentés sur le moteur/écrans P8 ; règles persistées, variantes navigables, stats et favoris séparés, tickers FR/EN. Dix suites Bowling et monétisation OK. Build/typecheck bloqués faute de dépendances, H/V statique uniquement ; échec navigation FR préexistant. Intégration utilisateur non vérifiée.

2026-12-28 — Bowling P11 V29(1) : centre stats premium à 7 onglets paginés (X01), données History V4 par profil/variante/période, scores bruts/compensés, Baker équipier/équipe, dossiers de records, comparaison, classement, historique P8 et KPI Home. 11 suites Bowling et monétisation PASS. P1/P2 et navigation FR : assertions préexistantes obsolètes/en échec. Typecheck/Vite absents ; H/V seulement statique. Intégration utilisateur non vérifiée.

2026-12-29 — MSS_BOWLING_P12_AXE_P3_COMPETITIONS : base Darts-Counter-V7(2)(4).zip. Ligues et tournois individuels locaux pour Bowling et Axe, résultats réconciliés depuis History V4, mode Axe classique jouable, reprise, analytics et isolation. 11 suites Bowling + P1/P2 + P12 + test monétisation PASS ; build et H/V réel non vérifiés (dépendances absentes). Détails et limites : docs/MSS_BOWLING_P12_AXE_P3_COMPETITIONS.md. Aucun déploiement.

- 2026-12-29 — HOME PREMIUM P1 : code intégré sur V7(5) isolée ; tests ciblés PASS ; compilation/rendu H/V et flux réel restent à valider. Aucun déploiement.

- 2026-12-29 — HOME PREMIUM P2 : gabarit commun H/V, 2/4 bandes publicitaires existantes, rotation synchronisée, commandes rétractables et saisons adaptatives implémentés sur V7(4). Cinq suites ciblées PASS; build gardes OK mais TypeScript/Vite, installation et rendu navigateur bloqués. QA appareil encore requise. Aucun déploiement.

2026-12-29 — Home P9 : actions illustrées, suppression Patch Notes, accès aux stats et modes de jeu existants, P8 conservé. Tests Node P9 (304 résolutions), P1, P3, Wave61 V43 et monétisation PASS. Typecheck/build et QA navigateur bloqués (npm 403, TS/Vite/Chromium absents), test P2 ancien échoue déjà sur V8. Voir HANDOVER.


### 2026-12-29 — Samsung Viewer V245 rebasé sur V10 (hook crash)
- **Référence exacte :** `Darts-Counter-V7(10).zip` ; correction précédente V245 réintégrée dans `src/App.tsx` **sans écraser** l'ajout V10 `winnerTeamRaw` / `winnerTeamIndex` (statistiques Baby-Foot).
- **Correction limitée :** `useViewerInteractiveBridge` déplacé dans `src/lib/viewer/ViewerInteractiveBridgeHost.tsx`, monté pendant le splash et dans le rendu normal ; `// @refresh reset` pour éviter la reprise du mauvais ordre de hooks après HMR.
- **Contrôle :** `tools/test-samsung-v245-boot-hooks.mjs` étendu pour préserver le correctif Baby-Foot. Tests statiques / compilation partielle seulement ; démarrage StackBlitz et synchronisation TV/téléphone réels toujours à vérifier après intégration.
- **Inchangés :** moteurs de jeux, historique, profils, NAS, modules de synchronisation V244, CSS TV, Android. Aucun déploiement exécuté.

## 2026-12-29 — HOME PREMIUM P11 RESPONSIVE HARMONY
Référence exclusive Darts-Counter-V7(1)(6).zip RC22 (SHA-256 59ab714453f456816f2ec4243ba20ad86ec0f58fc7e5144b0ca9a258412fccf6). Travail isolé sans push/déploiement. Grille mobile paysage 2×2 égale, header/rail/KPI proportionnés, tickers réels, rotation des informations à deux cellules, footer adaptatif, mesure du slot publicitaire corrigée uniquement pour P11. PC/TV/portrait conservés côté code. P1/P3/P9/P10/P11 et monétisation PASS ; P2 échoue déjà dans la référence. 80 budgets calculés, 81 combinaisons de pools. Typecheck et build final bloqués par dépendances absentes (npm E403) ; Chromium binaire absent, contrôle visuel et appareil réel non réalisés. Voir docs/MSS_HOME_PREMIUM_P11_RESPONSIVE_HARMONY.md pour le protocole et les limites.

## 2026-12-29 — MSS PUBLIC WEBSITE P9
Base exclusive Darts-Counter-V7(3).zip (f2453284cd235598b8d576183141f442c9d4765689fa79cacc9abfc9b076bef4) + Acquisition P8 (af45d1cdc253eed85cbc3ce091ec2ca9eed91bd6ea47334767bbf770f86b22f8). Vitrine statique FR/EN, /landing/ canonique FR, 44 pages, 13 modules actifs et 12 désactivés, 6 autorisés Android Store V1. WebP P8 et logos réels ; aucun changement moteur, consentement, ads.txt ou données ; aucune suppression ni déploiement. Test P9 et audit SEO PASS (313 URLs, 2 558 références locales), TypeScript et Vite absents, Chromium binaire absent ; build gardes OK puis bloqué. Voir docs/MSS_PUBLIC_WEBSITE_P9.md pour le périmètre et les vérifications à reprendre.

## 2026-12-30 — HOME PREMIUM P13 PC TICKERS REBASE V11
Référence actuelle exclusive : Darts-Counter-V7(11).zip RC22, SHA-256 af98d51da5408caa9e13450c028631c258ad35d276022eff3cfcd3c905fda929. Comparaison binaire avec la base V7(6) du P13 : 10 fichiers existants (code et test) strictement identiques, un helper nouveau absent, 3 documents de suivi divergents conservés intégralement puis complétés. Réintégration de la correction P13 dans la copie V11 sans conflit, sans modification de l'application hors accueil. PC paysage non compact : bouton React avec une image seule, sans label visible ni chevron, ancrage flex au bas de la carte, ratio conservé, détection locale PC tactile/fenêtre étroite ; clic, route, paramètres et libellé accessible préservés. P11 mobile, portrait, TV, publicité et autres fonctionnalités inchangés côté code. En ligne : ticker Jeux de repli faute de ticker dédié identifié. Import Agenda absent retiré de HomeInfoAction (autres imports Agenda préexistants hors périmètre, non modifiés).
Contrôles exécutés sur V11 patché : tests Home P1, P3, P9 (304 résolutions de route), P10/P11 (81 pools, 80 budgets théoriques), P13 (via test-home-premium-p12.mjs : 13 classifications et contrats source), npm run test:monetization PASS. P2 échoue avant et après (1 HomeHousePromo au lieu de 2, test historique obsolète). Le test P12 original échouait avant patch sur l'asset Agenda manquant. npm run typecheck bloqué par TypeScript absent, npm run build gardes OK puis échec Vite absent, npm ci HTTP 403 (zustand) ; Chromium et Playwright sans binaire : rendu réel/clic non validés. À vérifier sur StackBlitz PC 1280×720, 1440×900, 1920×1080, fenêtres étroites/tactiles, navs ouvertes/fermées, avec et sans profil, puis mobile/TV/portrait. ZIP différentiel 14 fichiers, aucune suppression, aucun push/déploiement.

## 2026-12-30 — X01 TEAMS P1 (rc22)
- Base exclusive : `Darts-Counter-V7(12).zip` SHA256 `de7c73b015ec582130f5cbe9d2d36ae513d422514f8616639690116370cebabf`. Pas de commit ni de déploiement.
- Audit : route active `X01PlayV3.tsx` ; `X01Play.tsx` ancien et `useX01TeamsRuntime.ts` non raccordé à cette route, conservés. Le moteur V3 est la source de vérité ; prévisualisation et entrées batch s'arrêtent à la fléchette terminale, aucun MISS de complément en BUST/FINISH. Qualification explicite des doubles de finition éligibles, inconnus conservés, bots : intention issue de la cible réelle simulée.
- Historique : projection partagée des visites, statistiques individuelles et collectives, First 9 par manche, avatars et index dérivé invalidé (version cache 5). Récupération en lecture uniquement, conditionnée par ordre, impacts disponibles, et concordance avec curseur final. Aucun export personnel dans le patch. Les anciennes intentions absentes restent inconnues ; données non vérifiables non remplacées.
- Preuves : test Teams P1 (prévisualisation, intentions, moteur réel, replay, archives, rejet incohérences) réussi ; export fourni : 65 visites, 188 fléchettes, 5 busts, 2 finishes (16 et 4), First 9 retrouvées ; test multileg/undo : 21 scénarios OK ; timer : 17 scénarios + 752 fins de set OK ; compact : 6/6 ; régression V3 lancée directement sous Node 24 (résolveur de fichiers TS) : tous les tests réussis.
- Blocages : `npm run typecheck` sans TypeScript, `npm run build` gardes OK mais Vite absent, commandes npm `test:x01v3`/`test:x01-pro` sans esbuild/TypeScript. Aucun test interactif navigateur, téléphone, TV, ni session réseau. Intégration par le propriétaire à confirmer.
