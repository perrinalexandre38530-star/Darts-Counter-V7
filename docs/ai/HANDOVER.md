# Relais courant
Mission : AI DEVELOPMENT BRIDGE P1. Base : Darts-Counter-V7(16)(1).zip (rc20). Aucun commit GitHub confirmé. Patch documentaire uniquement ; intégration non confirmée. Prochaine étape : P2, comparer référence StackBlitz/GitHub et cartographier les contrats techniques. Ne pas écraser les travaux parallèles.
## Modèle à actualiser à chaque mission
- ID / objectif / critères d'acceptation :
- Référence exacte et commit si disponible :
- Branche / fichiers réservés / conflits potentiels :
- Décisions validées :
- Fichiers créés, modifiés, suppressions proposées :
- Tests exécutés (commande, résultat) :
- Tests non exécutés et raison :
- Risques / blocages / statut d'intégration :
- Prochaine action concrète :
## Transfert manuel
Joindre AGENTS.md, ce fichier et uniquement les documents/fichiers utiles à la mission à l'autre IA. Demander un patch relatif à la même référence. Vérifier le diff avant intégration ; ne pas transmettre l'intégralité des données utilisateur ni des secrets. Une seule IA écrit sur un même périmètre à la fois.

## Mission courante — X01 CROWD RECAP P2
- Base : Darts-Counter-V7(18).zip, rc20, branche locale mss/x01-stadium-recap-p2 ; commit de référence inconnu.
- Objectif : bilan comparatif manche/set, détail interactif des volées via X01RoundTable, chant intégral après « suivante ». Le MP3 de P1 reste intact (11,4155 s). Les sons de célébration simultanés sont mis en file ; arrêt sur mute, changement de match ou démontage.
- Fichiers : src/components/X01TransitionRecap.tsx/.css, src/lib/x01v3/x01CrowdCelebration.ts et x01LegOverlayV3.tsx, src/pages/X01PlayV3.tsx, tools/test-x01-crowd-recap-p2.mjs. Aucun fichier supprimé ; moteur, historique et règles inchangés.
- Preuve : node tools/test-x01-crowd-recap-p2.mjs (audio simulé et vrai modèle replay : OK). npm run typecheck et npm run test:x01-pro impossibles sans node_modules/typescript. Rendu et écoute sur appareil non testés.
- Suivant : appliquer le ZIP différentiel à V18 ; vérifier duel/équipes/multi, score-only et set, en portrait/paysage ; cliquer suivante avant la fin du chant, puis quitter et couper le son. Lancer les validations habituelles avec les dépendances installées.

## Mission courante — X01 CROWD RECAP P3
- Base : Darts-Counter-V7(18).zip rc20 + patch P2 produit précédemment, branche locale mss/x01-stadium-recap-p3. ZIP P3 cumulatif depuis V18 ; pas de déploiement.
- UI : visuels STATS existants FR/EN compact/large, médaillons Profil avec avatars résolus en jeu, lignes de comparaison lumineuses, nav résumé set/détail legs, données de score, performance et finition ; Hold/Break seulement en duel certifiable ; détail des volées conservé.
- Audio : gain intro 0,70 sur X01Play et X01PlayV3 ; gain tribunes 0,95 au lieu de 0,65 ; volume global/arcade conservé et changement de réglage observé pendant la lecture. Chant non modifié, lecture P2 continue après suivante. Overlay de fin de match conservé.
- Fichiers : P2 cumulatif et src/pages/X01Play.tsx, test P3. Aucune suppression, ni modification du moteur/archives, ni nouveau média.
- Tests ciblés Node v24 P2 et P3 OK (réels calculs replay et audio simulé, vérifications statiques des connexions). Typecheck bloqué par node_modules/typescript absent ; essai de rendu Chromium local bloqué par binaire manquant. Écoute et rendu applicatif à vérifier sur StackBlitz/appareil.

## Mission courante — X01 CROWD REACTIONS P5
- Base : Darts-Counter-V7(20).zip rc20 + MSS_X01_CROWD_REACTIONS_V20.zip (P4 récupéré et vérifié) ; branche locale mss/x01-crowd-nine-darter-p5, sans push.
- Objectif : au troisième round d'un 501 double-out, après six fléchettes réelles du même joueur et de la même manche, vérifier toutes les routes de finish possibles après chaque impact avec le solveur de checkout existant. Encouragement pour une route encore possible ; yeah sur le neuvième dart validant le double ; disappointed une seule fois dès que la sortie devient irréalisable. Hors tentative : règle T20/180 P4.
- Périmètre : Keypad et cible uniquement, pas de BOT, d'externe, de saisie agrégée ni d'impacts synthétiques. Pas de 9-darter individuel inféré en équipe. Aucun changement de règles, de gains ni de fichier son P4.
- ZIP cumulatif depuis V20 : X01PlayV3.tsx, x01CrowdReactions.ts, 3 MP3 P4 inchangés, test P5 et docs. Aucune suppression.
- Tests : node tools/test-x01-crowd-nine-darter-p5.mjs OK, 236 routes de checkout valides entre 141 et 170, bull, erreurs sur les trois impacts, scores sans checkout, replay incomplet/agrégé et règle 180 classique. Typecheck/build et écoute réelle non vérifiés (dépendances absentes).

## Mission courante — X01 EXPLOITS P6 / V22
- Référence exacte : Darts-Counter-V7(22).zip (rc20), branche locale mss/x01-spectacular-events-v22 ; aucun push ni déploiement.
- Ajout d'une détection centrale pure de volées spectaculaires et 9-darters (501 DO individuel ; 6 impacts réels et sortie possible à la 3e volée, réussite exacte sur la neuvième fléchette ou perte documentée). 180, 177, 174, 171, 170 hors checkout, Big Fish 170, T18×3, Bull×3, checkouts 160/161/164/167. Les scores seuls ne certifient pas un pattern ou un 9-darter. Les équipes ne sont pas assimilées à un exploit individuel. Pas de modification moteur, audio ou original des historiques.
- Visuel flottant 2,7 s non bloquant, habillage réutilisant l'image STATS MSS, coloris et intitulé selon l'exploit. Déclenché sur volée validée manuelle/voix/externe/bot, pas sur brouillon/restauration ; aucun nouveau son. Métriques recap leg/set, résumé match, carte historique et détail, panneau profil et StatsHub ; compteurs dans summary.x01AchievementsV1 et projection canonique, sans nouveau stockage parallèle. Récupération des exploits observables uniquement sur anciennes volées modernes disponibles ; pas de garantie de couverture historique exhaustive.
- Test : node tools/test-x01-achievements-v22.mjs OK (projection réelle replay, échecs/réussites/score seul/padding/bust/set, identité canonique et lecture historique) ; P5 236 routes checkout OK. Typecheck bloqué par absence de node_modules/typescript ; build et tests d'interface/appareil non exécutés. Vérifier visuels en portrait/paysage, transitions/undo, stats après sauvegarde puis rafraîchissement.

## Mission courante — X01 STADIUM EXPLOITS P7 / V22
- Référence : Darts-Counter-V7(22).zip + MSS_X01_EXPLOITS_P6_V22.zip, branche locale mss/x01-stadium-p7 ; patch cumulatif depuis V22, sans push.
- 10 nouveaux tickers WebP originaux créés pour les exploits P6, affichés au premier plan 2,7 s ; joueur et détails préservés, pas de ticker d'échec. Pas de modification des règles ou compteurs.
- Option Ambiance tribunes ON/OFF (OFF initialement, choix mémorisé par compte) dans X01 guidé/complet, rapide et setup hôte online. Lecteur séparé des annonces et du chant de victoire ; gain relatif 0,26 × volume bruitages global, respecte mute. Arrêt à la fin du leg/set/match ou ouverture du résumé ; reprise en jeu, nettoyage démontage/page cachée, reprise sur geste si autoplay bloqué.
- Source audio fournie : Arena-Fight-_-Medieval-Ambience-_-1-Hour-_dnd_1.mp3, ~91 Mo. 12 extraits distincts de 30 secondes répartis dans l'heure, mono 22,05 kHz, MP3 32 kb/s, filtre 110–6500 Hz, normalisation -23 LUFS, fondus 0,65/0,8 s ; total 1 445 928 octets. Lecture mélangée sans répétition immédiate. Enregistrement source non remplacé, ambiance médiévale utilisée comme fond, pas une captation PDC certifiée. Nouvelle couche de sons ciblés à venir ; API setDuck préparée mais non branchée.
- Tests : node tools/test-x01-ambience-p7.mjs, test-x01-achievements-v22.mjs, test-x01-crowd-nine-darter-p5.mjs OK. Les 12 MP3 sont décodables (ffmpeg), 10 WebP présents, git diff --check OK. Typecheck bloqué par node_modules/typescript/package.json absent. Aucun test de rendu/écoute sur appareil ni déploiement.
- Prochain contrôle : lancer une partie avec ON et OFF, passer une manche/set ou ouvrir un résumé, couper/rétablir le son global, vérifier reprise et non-coupure du chant, déclencher un 180 et un Big Fish en portrait/paysage.

## Mission courante — X01 STADIUM STICKERS P8 / V22
- Référence : Darts-Counter-V7(22).zip + MSS_X01_STADIUM_EXPLOITS_P7_V22.zip, patch cumulatif. Correction visuelle demandée : remplacer les images panoramiques par des stickers arcade du type GOLF EAGLE/BIRDIE, véritable transparence alpha.
- Les dix mêmes chemins WebP sont remplacés par des illustrations 800 × 450 transparentes. Le composant overlay utilise un sticker sans cadre ni fond rectangulaire ; ombre portée, léger voile global (comme GOLF), animation CSS pop/fondu sur 2,7 s ; mode réduction de mouvement respecté. Nom du joueur et éventuel finish ou exploit secondaire en texte non encadré. Aucun changement de règles, mapping, audio, statistiques ni déclenchement.
- Tests ciblés P8 (alpha, coins, taille, CSS, durée, mapping), P7, P6 et P5 réussis. Vérification visuelle de la planche détourée sur fond gris. Compilation intégrale et rendu dans l'application sur appareil non testés, dépendances non installées. Aucun déploiement.

## Mission courante — X01 STADIUM HIGH SCORES P9 / V22
- Référence : Darts-Counter-V7(22).zip + MSS_X01_STADIUM_STICKERS_P8_V22.zip, patch cumulatif. Pas de push ni déploiement.
- 22 scores réalisables 150–180 sur trois fléchettes : 150,151,152,153,154,155,156,157,158,159,160,161,162,164,165,167,168,170,171,174,177,180. Neuf impossibles : 163,166,169,172,173,175,176,178,179. Table centrale X01_HIGH_SCORE_IDS ; 16 nouveaux stickers WebP 800×450 RGBA (150 normal en plus du Triple Bull et 15 scores absents). Le 162 accepte désormais toutes ses routes valides. Big Fish et Big Checkout gardent leur catégorie dédiée, comme Triple Bull ; pas de double comptage avec le score normal.
- Déclenchement sur volées validées, y compris saisie totale documentée si score réalisable ; refuse total impossible, bust, fausse volée synthétique et plus de trois impacts exacts. Compteurs intégrés aux vues existantes par liste centrale. Le marqueur scoreRange:1 identifie les nouveaux rapports ; anciens rapports conservés et complétés par maximum observé des compteurs numériques si volées historiques explicites disponibles, sans addition ni fabrication de données manquantes.
- Tests P9 (470 combinaisons ordonnées de vrais hits, 22 scores, 9 exclusions, score-only, bust, Triple Bull/Big Fish/Big Checkout, historique et transparence de tous les stickers numériques), P8, P7, P6 et P5 : OK. Contrôle visuel des nouveaux WebP sur fond gris. Pas de changement des fichiers audio ni animation. Typecheck intégral impossible sans dépendances TypeScript ; QA réelle sur appareil non réalisée.

## Mission — MSS MUSIC P45 (2026-12-25)
- Base exacte : Darts-Counter-V7(2).zip, SHA-256 00a9586cdf583d57d19ed27fde6bf64b0d0673bdf11561c2d148c9e3c03fbd26, copie isolée sans dépôt Git fourni ; aucun push ni déploiement.
- Audio Android : protéger la lecture contre le micro passif, conserver les métadonnées automatiques et le micro explicite Awena/X01. Pas de suppression. Limite : mot d'éveil en attente pendant une lecture Android. Priorités locales par jetons.
- Détails, six tests réussis, échecs historiques indépendants et protocole physique : docs/MSS_ANDROID_AUDIO_STABILITY_P45_V2.md. Typecheck bloqué faute de TypeScript ; reconstruction Android et validation physique à réaliser.

## Mission — X01 STADIUM P23 SWEET CAROLINE (2026-12-25)
- Référence : Darts-Counter-V7(3).zip, SHA-256 047fd5524b32d74f87faa04fe03fa48d3552cd1c3473839b4640452eade80302. Copie ZIP isolée, pas de push ni déploiement.
- Correction localisée : supprimer le gain spécifique Sweet Caroline (3,4 au lieu de 1,65) dans le mix X01 ; conserver le normaliseur et les autres gains. MP3 fourni : EQ -3 dB à 2,7 kHz (Q 1,1), shelf -5 dB à 4,2 kHz (Q 0,707), niveau -3,8 dB, stéréo 32 kHz MP3 96 kb/s. Durée décodée inchangée (49,062 s à 48 kHz). Aucun autre son modifié.
- Mesure FFmpeg LUFS intégrés et estimation du gain du moteur (RMS central, pic, master 0,26, volume bruitages 100 %, hors foule/crossfade) : Sweet Caroline -15,9 avant, -26,0 après ; 14 autres chants de -27,3 à -23,1 (médiane environ -25,3). Le niveau acoustique sur téléphone dépend du volume matériel.
- Tests : node tools/test-x01-ambience-p7.mjs OK, assertion de parité de gain pour 15 chants, cycles aléatoires, fondu 4 s, duck, arrêt, 32 MP3 et 10 WebP. Décodage MP3 et durée vérifiés. Typecheck/build et écoute physique non exécutés. Aucun changement Android natif. Intégrer le ZIP différentiel puis écouter avec même volume que les autres chants.

## AWENA – 5 guides validés (27/12/2026)
Base exacte : Darts-Counter-V7(1).zip fourni. Réintégration checklist, import groupé local transactionnel, priorité aux éditions validées ; 5 PDF inchangés, pack privé séparé. Tests import simulé, checklist, catalogue et liens PASS ; compilation complète bloquée par dépendances absentes. Pas de publication ni déploiement. Voir [AWENA_GUIDES_VALIDES.md](AWENA_GUIDES_VALIDES.md).

## Rebase AWENA — 5 guides validés (27/12/2026)
Référence : Darts-Counter-V7(3).zip, SHA-256 c9e039f46e22201ebf6e8d8167998dc89bf8a8eaa5d41c3dc2043f6dcddf5904. Les 4 documents de la précédente intervention étaient présents, mais les 17 fichiers de code/tests étaient absents ou identiques à leur base antérieure. Réapplication sans conflit. AcademyMssEdition, AcademyTarget, AcademyVisualNotes et academyMssEdition.css de la référence conservés sans modification. Pack privé des 52 pages inchangé. Tests ciblés sur cette référence : import du lot réel (IndexedDB simulé, adaptateur ZIP Node), checklist, catalogue/liens, Worker distant : PASS. Typecheck bloqué par dépendances TypeScript absentes ; build/appareil non vérifiés. Aucun déploiement.

## MSS BOWLING & AXE THROWING P1/P2 — 28/12/2026
- Référence : Darts-Counter-V7(2)(1).zip (SHA-256 c2b7a0cd17a227e9ec6c2f7efd64b5310ea72234bd337958d7bb4002e9738bd2), rc20, travail isolé depuis ZIP, sans push ni déploiement.
- B15C8 : 24 chemins, 0 fichier identique à la base (patch postérieur), 0 chevauchement avec P1/P2. À appliquer séparément au besoin ; aucun fichier B15C8 ni réglage publicitaire écrasé.
- P1 : catalogue, contexte, GameSelect, switch, Réglages, routeur App réel et routeur auxiliaire, Agenda, BottomNav commune. Prévisualisation Web/PWA ; whitelist Android Store inchangée. Écrans sans moteur explicitement indisponibles, aucune partie ni donnée fictive. Profils communs préservés ; pas de récupération X01 pour les deux nouveaux sports.
- P2 : badges originaux 512×512 alpha, références Darts/Baby-foot/Dice Game/Tossit ; tickers FR/EN en 1200×230 et 720×250, CSS portrait/paysage. Aide InfoDot classique (Awena spécifique et jingles à venir). Emplacements PageAdBanner déjà autorisés, logique de consentement inchangée.
- Tests ciblés Node 24 : tools/test-precision-sports-p1-p2.mjs PASS. Build : cinq garde-fous existants réussis, Vite absent. Typecheck bloqué (node_modules/typescript absent). Rendu complet, téléphone/TV et APK non vérifiés. Plusieurs logos (19 chemins GameSelect) sont déjà manquants dans le ZIP de référence ; ne pas substituer des faux logos ni prétendre que le build intégral passe.
- Prochaine phase : P3 moteur Bowling (tests unités frames 1–9, frame 10, strike/spare/bonus, parties parfaites), P4 scoring réel ; P5/P6 Axe Throwing, P7 stats/history. Vérifier visuellement GameSelect/menus en Web avec médias complets et dépendances installées.

## MSS BOWLING P3 — 28/12/2026
- Base Darts-Counter-V7(2)(1).zip + MSS_BOWLING_AXETHROWING_P1_P2.zip, copie isolée sans push/déploiement. ZIP P3 incrémental, à appliquer après P1/P2. Aucun chemin B15C8 touché.
- Moteur TypeScript autonome et déterministe Ten-pin standard, basé sur USBC règle 2 : 10 frames, bonus différés, rack dixième frame, F, sélection exacte facultative sans déductions fictives, multijoueur à l'ordre fourni, ex æquo conservés, journal versionné rejouable, undo même après fin de partie. Aucun changement de route, UI, publicité ou base de données. Le jeu reste non lançable dans l'interface à cette étape.
- Tests Node 24 : 7 groupes PASS (241 fins de 10e valides, 90 invalides, 5 000 parties comparées à un oracle indépendant), contrat P1/P2 PASS. Typecheck bloqué par TypeScript absent, build : 5 gardes OK puis Vite manquant. Rendu non testé. Voir docs/MSS_BOWLING_P3_ENGINE.md.
- P4 : configurateur Partie Rapide/Arcade Ten-pin puis plateau horizontal/vertical, keypad et quilles interactives raccordés au vrai moteur, profils sélectionnés, annulation et résultat. P5/P6 Axe Throwing, P7 intégration historique/stats.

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

## 2026-12-28 — BOWLING P10 — Variantes jouables
Base exclusive : Darts-Counter-V7(25).zip, SHA-256 e0a7a1b04f93a98abe359c3f6357a49986b5ae47ff6ca6d2dd8d5639ce7c24f1. Patch différentiel MSS_BOWLING_P10_GAME_VARIANTS.zip, sans suppression ni déploiement.
- Moteur v1 conservé : rules optionnel, absent = classique. No Tap 9/8 créditent 10 sur rack complet (bonus inclus) tout en conservant les quilles réelles. X* = strike accordé. Baker : deux lignes équipe, rotation complète par frame, 2–5 membres de taille égale ; à 5 chacun joue deux frames, tailles 3/4 inégalement réparties. Bonus frame 10 au même membre. Contributions réelles individuelles, score collectif uniquement. Handicap : moyenne individuelle saisie et figée, référence défaut 200, taux défaut 90 %, arrondi inférieur de la compensation positive ; brut conservé, classement par score compensé, cumul en équipes.
- Même route Bowling et même type bowling_tenpin pour compatibilité History V4/compact ; variant/rules ajoutés, reprise/checkpoints et revanche réutilisés. Favorites selon historique terminé à profil local, y compris membres Baker. Stats séparées par variante. Tickers 1200×230 FR/EN composés avec l'illustration bowling de référence ; aucun changement des menus Home/Agenda/Compétitions P9.1, composants P8 ou DARTS hors raccord routing commun.
- Tests Node : dix scripts Bowling P3–P10 OK (dont 5000 parties classiques, tests de rack, scores, reprise, compact, revanche, stats, tests structurels responsive). Trois anciennes assertions statiques adaptées à l'activation des variantes et au resolver du test P6. Monétisation OK. Typecheck bloqué : TypeScript absent ; build : gardes préalables OK, Vite absent. Navigation : un échec connu sur LangContext FR, confirmé présent dans le ZIP original non modifié. Pas de validation visuelle H/V sur navigateur ni de déploiement. Vérifier 2×5 Baker et Handicap en configuration guidée et complète sur téléphone/tablette après intégration.
