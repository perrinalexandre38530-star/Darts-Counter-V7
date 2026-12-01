# PATCH MSS LIVE SPORTS V286 — résultats natifs par source

Base stricte : `Darts-Counter-V7(3).zip`, qui contient déjà le moteur et l'interface V285. Ce patch conserve les changements V285 (liste compacte, isolation des sports, ping-pong paginé, relais multiples, protection de quota). Il remplace seulement les fichiers listés dans le ZIP.

## Installation

1. Extraire le patch à la racine du dossier V7(3), en acceptant le remplacement des fichiers existants. Ne pas remplacer le projet entier.
2. Déployer le frontend ET les Pages Functions Cloudflare (`npm run deploy:pages` depuis la racine du projet, en utilisant la branche de production configurée). Aucun secret ni migration Supabase ajouté.
3. Vérifier `https://multisports-scoring.pages.dev/api/sports-live/darts/health?v=286` : `revision:286`. Pour Android installé, reconstruire et installer le paquet correspondant.
4. Dans LIVE SPORTS > SOURCES, le bouton RÉSULTATS MSS ouvre immédiatement la recherche interne avec la source présélectionnée. Le bouton SITE est secondaire. Les cartes contiennent les scores et les détails natifs, pas des titres de presse.
5. Vérifier les réponses réelles : `node tools/check-live-sports-production-v286.mjs`. Le contrôle échoue si le déploiement est ancien ou si une discipline ne reçoit aucun score.

## Changements

- Retrait de la classification PDC des titres de presse en résultats, y compris anciennes entrées en cache portant l'identifiant pdc-result-*. Aucun événement de calendrier ne remplace un match dans la fenêtre Résultats.
- Navigation interne depuis les sources, avec alias DCTV / DartConnect, et filtre appliqué aux réponses locales et distantes. La liste principale compacte V285 reste inchangée.
- Recherche darts : collecteurs publics existants, partenaires autorisés et relais fédéraux interrogés indépendamment en première page ; résultats archivés dans R2 lorsqu'il est disponible. Les autres sports recherchent aussi les relais autorisés indépendamment des résultats d'autres fournisseurs. Les collecteurs publics OpenFootball / TheSportsDB ne sont plus bloqués par la présence d'un autre fournisseur.
- Imports fédéraux : conservation explicite des métadonnées `competitionMeta.level` (elite/pro/semi_pro/amateur/grassroots/mixed), `family`, `countryCode`, `continent`, `regionLabel`, `tier`. Aucun tournoi de club étranger n'est classé en France sur le seul critère amateur. Les niveaux inconnus restent non renseignés. Les divisions OpenFootball déjà présentes sont D1/D2 professionnelles.
- Filtrage serveur des scores incomplets et éditoriaux également sur results-search, avec isolation par discipline. Révision API et UI 286.

## Tests et limites

`node tools/test-live-scores-v286.mjs` : PASS sur réponses simulées, avec les 11 sports du runtime, recherche fédérale amateur, conservation du niveau/région, 51 scores ping-pong, relais multiples, filtrage sport et faux résultats, alias DartConnect, collecte MODUS simulée et fournisseurs indépendants. Transpilation syntaxique des 10 fichiers TS/TSX du patch : PASS. Syntaxe du diagnostic de production : PASS.

Ces tests ne certifient pas la disponibilité actuelle des sources externes. Aucun nouveau fournisseur autonome vérifié, aucun déploiement réel ni build complet/Android effectué ici. Les sources sans flux connecté ne peuvent pas produire de scores : DartUP/DartConnect nécessitent les droits partenaires adéquats, les autres fédérations un flux exploitable et autorisé. Les classements individuels chronométriques nécessitent un modèle distinct. La couverture exhaustive mondiale reste à réaliser ; ne pas assimiler un annuaire à un flux de données. Le patch n'est pas une garantie que toutes les disciplines sont alimentées en production.
