# MSS — Bowling & Axe Throwing P1/P2

## Installation
Extraire à la racine de Darts-Counter-V7(2)(1).zip en conservant les chemins. Ne pas remplacer tout le projet. Le patch Cloudflare B15C8 ne partage aucun chemin modifié avec celui-ci. Il reste séparé. Aucun fichier supprimé.

## Parcours
Sur Web/PWA : GameSelect > Bowling ou Lancer de haches > Home > Jeux > Partie rapide / Arcade ou entraînement / défis. Navigation commune MSS (profils, agenda, compétitions, statistiques, réglages). SportQuickSwitch et choix de sport dans Réglages. Rafraîchir pour vérifier la préférence active. Les moteurs, entraînements, compétitions et statistiques dédiées restent à venir ; leurs accès ne lancent pas Darts. Les sports de prévisualisation ne sont pas ajoutés à la whitelist Android Store, comme les autres disciplines non validées.

## Visuels
Deux nouveaux logos inspirés des logos réellement présents : badge noir, anneaux néon, texte jaune, icône centrale sport. Logos WebP 512×512 avec transparence ; huit tickers FR/EN (paysage 1200×230, portrait compact 720×250). Les logos sont générés et les bandeaux sont composés à partir d'eux. Menus FR/EN/ES, images FR/EN. Les anciens logos ne sont pas remplacés.

## Vérification
- Node 24 : `node tools/test-precision-sports-p1-p2.mjs` OK (catalogue réel, routes et contrats sources, médias, whitelist et CSS).
- `npm run build` : garde-fous Theme Catalog 110/110, Backup V169, Personal Cloud V148, Stats/History/Backup W9 et Cloud Startup V148 OK ; échec de démarrage Vite (dépendances absentes).
- `npm run typecheck` : TypeScript absent, résultat non validé.
- Aucun test de rendu de l'application sur téléphone/TV ni test Android physique. Le ZIP référence seul ne contient pas 19 logos WebP importés par GameSelect ; restaurer les médias statiques d'origine depuis la copie complète avant build si nécessaire. Les quatre badges présents ont été inspectés, les autres non.
- Pas de certificat « sans régression » tant que le build et les essais H/V réels ne sont pas terminés.
