# MSS BOWLING P7 — Premium gameplay & analytics
Référence unique : Darts-Counter-V7(19).zip, SHA-256 ab6c3169b1bfd17fa45f44ffe8a06d92787be72988225f8d89523b8d364ce70a ; rc20 ; copie isolée sans push ni déploiement.

## UI
- Ticker Classic FR/EN conservé, cadre supprimé, résumé horizontal avec joueurs/équipes dans le slot matchScoreboard de GameplayLayout. Carte active inspirée de Shove (avatar rond, fond dégradé, score central, 3 KPI vert/cyan/or). Quilles = restantes sur le rack. Suppression des cases de lancers et de la ligne redondante du keypad.
- Palette de joueurs X01 réutilisée sans modifier X01 : stable par identités, distance perceptuelle maximale. Scorecards à dix frames, bonus non résolus identifiés par « … », choix de couleurs cohérents sur cartes, classement, résumé, logs et comparaisons.
- Stats flottantes et rapport historique : quatre onglets ; Recharts déjà déclaré, ResponsiveChartBox commun, SparklinePro utilisé par X01MultiStatsSparkline ; courbes de cumul réel (null sans bonus), barres de score, donut des frames complètes, ratios avec dénominateurs réels, séries maximales non chevauchantes, records personnels issus des parties Ten-pin terminées autres que la partie affichée. Chargement du module graphique à la demande. Classement table individuelle + équipes, logs par frame/joueur, lancers et bonus confirmés/en attente.
- Responsive : slots GameplayLayout conservés, CSS exclusivement ten-pin. Phone portrait scroll limité à zone score ; en paysage court zone joueurs scrollable, keypad indépendant.

## Persistance
- Historique V4 et codec existants inchangés. Nouveau helper détermine préfixe de frames complètes. Strike F1–F9 immédiatement sauvegardé, F10 seulement quand toutes les boules nécessaires sont jouées (2 ou 3). Les bonus d'une frame précédente peuvent être confirmés en RAM avant validation de la frame courante.
- Undo dans le brouillon : aucun I/O ; undo traversant une frame validée remplace le checkpoint par le préfixe complet et garde les lancers restants en RAM. Anciens checkpoints partiels compatibles. Sortie via retour : avertissement si brouillon, avant rechargement via beforeunload si navigateur le permet. Lancer non validé perdu après fermeture forcée ; décision explicite de ne pas stocker de brouillon. Une partie terminée suit le pipeline final existant.
- Aucun changement moteur, History, X01, navigation ou monétisation. Aucun fichier supprimé.

## Tests réels
- Node 24 : P1/P2, P3 (241 fins de 10e valides, 90 invalides, 5 000 parties oracle), P4.2/P4.3/P5/P6/P6.1/P7, monétisation : PASS. P7 : undo, préfixes, round-trip du format existant, ordre multijoueur, cinq variantes 10e, 300, bonus, historique sans doublon et palette stable.
- Syntaxe TS/TSX Babel : PASS (pas un typecheck). npm run typecheck : TypeScript absent. npm run build : garde-fous existants OK puis Vite absent. npm run test:navigation-performance : contrat traduction FR échoue (App/LangContext/AwenaProvider/test inchangés). Chromium local : exécutable manquant, rendu H/V non validé. Pas de test IndexedDB réel, ni déploiement.
- À vérifier sur StackBlitz/appareil : portrait 360×640 et paysage 640×360, 12 joueurs/équipes, modales graphiques, pause après premier lancer, fermeture/reprise et annulation de frame validée, 10e spare/strike, rapport terminé.
