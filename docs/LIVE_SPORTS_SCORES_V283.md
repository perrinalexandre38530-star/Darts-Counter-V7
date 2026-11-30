# V283 — Disponibilité des scores et recherche indépendante

Base exacte : Darts-Counter-V7(17).zip (V282 présent). Extraire les fichiers du patch à la racine.
Aucune migration Supabase. Déployer Cloudflare Pages **avec les Functions**, le frontend et, si nécessaire, le nouveau paquet Android.

## Priorité P4/P5/P6/P7
- `/api/sports-live/<sport>/overview` sans phase et `phase=full` renvoient désormais le flux structuré (`fast`), pas uniquement les actualités. Le client V283 demande explicitement `phase=journal` pour son deuxième passage. Les anciens clients qui appelaient `full` ne reçoivent plus le journal sur ce passage ; leur collecte deep reste disponible.
- `/api/sports-live/<sport>/health` expose la révision 283 et les booléens de présence des configurations, jamais les valeurs des secrets. Aucun appel fournisseur sur cette route.
- Les erreurs du cache edge et de l'enrichissement des logos Darts ne doivent plus faire disparaître les scores reçus.
- Les caches et les réponses API écartent les scores incomplets ; 0 reste un score valide.
- Les disciplines non configurées réessaient périodiquement ; une erreur de collecte n'est plus effacée par la réussite du journal. Un état vide explicite et une action de relance apparaissent dans Accueil.
- OpenFootball (domaine public) : ajout Championship anglais, Eredivisie, Primeira Liga, soit neuf codes de championnat. Ces trois fichiers 2026-27 ont été consultés réellement et contiennent des scores finaux. Ce n'est pas un flux temps réel. Source : https://github.com/openfootball/football.json
- Recherche historique OpenFootball sans clé et sans R2 lorsque le fournisseur football principal n'a pas répondu avec des résultats/continuation, ou lorsque OpenFootball est sélectionné. Deux saisons par année civile, une par page ; les résultats sont filtrés ensuite. Selon l'année, certains fichiers sont indisponibles.

## Recette de production obligatoire
`node tools/check-live-sports-production-v283.mjs`
(ou ajouter l'URL de production en argument). Le script distingue un mauvais déploiement, des réponses non JSON, des erreurs, les scores complets et ceux des sept derniers jours. Échec si une discipline ne reçoit aucun score.
L'accès direct au serveur Pages n'a pas pu être vérifié depuis l'environnement de travail. Ne pas considérer les tests simulés comme une validation de production.

## Ce qui reste nécessaire
Darts : accès partenaires DartConnect/DartUP selon droits, DartsAPI si clé disponible.
Ping-pong : TABLE_TENNIS_API_KEY (le fournisseur propose une offre gratuite, à configurer sur le serveur).
Football : OpenFootball sans clé, football-data.org si configuré.
E-sport : OpenDota Dota 2 (V282).
Pétanque / baby-foot / Mölkky : des résultats sont publiés par les fédérations, mais pas de nouveau flux de scores réutilisable vérifié ici. Boulipédia indique une restriction FFPJP pour les sites tiers (https://www.boulipedia.com/resultat) ; demander un flux autorisé plutôt que contourner cette restriction.
Running / Fitness : les classements individuels nécessitent un modèle chronométrique dédié.
Tossit / Dice game : aucune source autonome vérifiée.
Les onze sports peuvent exploiter les imports officiels R2 et le relais V282, à condition d'obtenir/configurer de vraies données. Aucun score n'est inventé.

Tests : `node tools/test-live-scores-v283.mjs` et `node tools/test-live-scores-v282.mjs`. Réponses simulées. Les modules d'identité sportive, d'agenda et le reste du plan sont conservés sans changement. Le build complet et le rendu natif restent à valider.
