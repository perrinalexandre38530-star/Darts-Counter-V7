# LIVE SPORTS P7 — V7(33)

## Installation
Extraire à la racine de Darts-Counter-V7, écraser uniquement les fichiers inclus. Aucun secret ni paramètre Cloudflare ajouté. Le patch P6 est inclus : comparaison des trois fichiers communs à V7(31) et V7(33), identiques octet pour octet avant P6 ; les quatre autres fichiers P6 sont absents de V7(33). Ne pas réappliquer l'ancien patch P6 après P7.

## Périmètre
- Couche CSS scoped `.msc-live-root` : cartes homogènes, boutons 44 px, retour visuel des onglets, navigation et texte longs adaptables, résultats en deux colonnes en paysage large, focus clavier, mouvement réduit.
- Recherche résultats : icônes BottomNav, cartes avec logo officiel si `competitionMeta.logoUrl` existe (proxy existant), drapeaux de la compétition et des joueurs si codes explicitement transmis, scores alignés, date et source. Aucun logo ou pays inventé. En cas d'échec du logo, seule la métadonnée de pays éventuellement disponible est affichée.
- Onglets compétition : icônes BottomNav, adaptation en largeur.
- Traductions statiques de 33 libellés principaux, 22 langues, sans réseau. `useLiveUi` réutilise LangContext pour les autres libellés raccordés ; textes longs et statuts dynamiques existants dépendent toujours du système de traduction MSS. Il ne s'agit pas d'une traduction intégrale hors ligne de chaque phrase. Pas de modification des identités fournisseur ni des résultats.
- Dates de recherche, pays, statistiques de joueur et inventaire adaptés à la locale ; certains anciens formats restent inchangés.
- P6 réintégré : favoris et alertes locales, pas de notifications push hors application.

## Vérifications locales
Depuis la racine, Node avec TypeScript disponible :
```
node tools/test-live-dartconnect-partner.mjs
node tools/test-live-dartconnect-details.mjs
node tools/test-live-darts-player-directory-p3.mjs
node tools/test-live-darts-organizations-p4.mjs
node --experimental-strip-types tools/test-live-darts-archive-v254.mjs
node tools/test-live-darts-sync-route-v254.mjs
node tools/test-live-darts-following-p6.mjs
node tools/test-live-darts-ui-p7.mjs
```
Tests simulés, transpilation (pas un typecheck intégral). Compilation Vite, contrôle visuel sur appareil, traduction de chaque phrase et validation des flux réels non réalisés. L'ancien test à la racine `test-live-darts-results-search-v253.mjs` référence `../functions/` hors projet et n'a pas pu s'exécuter dans cette disposition ; inchangé. Les autorisations partenaires restent nécessaires.
