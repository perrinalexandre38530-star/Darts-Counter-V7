# MSS — P10 Vitrine publique FR / EN

## Base et périmètre
Différentiel établi sur Darts-Counter-V7(14).zip, SHA-256 4ef8b2006881adad4bf2f5ea5b7766e9f18d5ab38ec1ba9ab7a50728169201ee. Ce ZIP contient P9. Aucun moteur de jeu, stockage, scoring, RGPD, ads.txt ou code publicitaire n'est modifié. App.tsx : seul ajout du traitement des URL publiques directes de fiches Darts.

## Navigation et restauration
- Même gabarit et même CSS FR/EN, navigation globale par disciplines et sous-menu spécifique à chaque module. 13 disciplines activées dans le catalogue Web, 6 autorisées par la configuration Android Store V1.
- 48 pages P9/P10 générées, dont quatre nouvelles pages catalogues Darts/TOSSIT. 8 pages disciplinaires EN auparavant manquantes recréées.
- 172 entrées Darts (105 disponibles dans le moteur, 67 en développement), 7 familles du catalogue historique, FINISH DO, P'TIT 1, fiches individuelles et accès au catalogue illustré historique.
- 18 modes TOSSIT, descriptions FR et EN, menu dédié et règle officielle.
- 36 pages de guides historiques et découverte recolorées, contenu d'origine conservé, mêmes URL/canonicals/hreflang. Les ancres des guides Pétanque et Ping-pong sont reliées depuis les pages sportives dédiées.
- Entraînement, bots, online, Awena, organisations, statistiques, communauté, langues et présentation des écrans restent accessibles depuis la navigation pertinente ; les anciennes sections React sont réutilisées (pas de reconstruction d'interface de jeu).
- Les visuels P8 déjà présents sont réutilisés ; les trois captures historiques manquent dans le ZIP et ne sont pas inventées.
- EN : traduites les descriptions principales supplémentaires et les 18 modes TOSSIT. Les 121 descriptions Darts qui n'ont pas de traduction disponible restent en français, signalées. Certaines fiches React historiques emploient également des descriptions françaises de référence. Une traduction éditoriale complète reste à effectuer.

## Vérifications
- Génération Node : OK. La génération P9 conserve le point d'entrée historique appelé par l'outillage SEO.
- Test P9 : OK, 48 pages, vérification des liens locaux et 36 WebP.
- Test P10 : OK, 42 paires FR/EN, langue de destination, parité structurelle, 172 entrées Darts, 18 entrées TOSSIT.
- Audit SEO : OK, 317 URL locales et sitemap texte cohérents ; 0 erreur canonique, 0 page orpheline.
- Comparaison avec ZIP : 36 corps HTML éditoriaux d'origine conservés octet pour octet hors deux nouvelles ancres de guides.
- TypeScript : bloqué par l'absence de node_modules/typescript. Build : prébuild et garde-fous applicatifs passés, bloqué au lancement de Vite (vite absent).
- Responsive navigateur : bloqué, Playwright installé mais /usr/lib/chromium/chromium absent. Les media queries et la parité structurelle sont contrôlées ; aucune validation visuelle navigateur n'est revendiquée.
- Aucun déploiement réalisé.

## Application
Extraire à la racine du projet V7(14), accepter l'écrasement. Une fois les dépendances disponibles : npm run typecheck, npm run build, node tools/test-public-website-p10.mjs, node tools/test-public-website-p9-responsive.mjs. Le test responsive requiert Playwright et Chromium.
