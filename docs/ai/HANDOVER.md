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
