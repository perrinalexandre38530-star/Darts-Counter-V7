# DartConnect P2 — Fiches, statistiques et structures officielles

Base : `Darts-Counter-V7(25).zip`. Fusionner uniquement les fichiers du patch puis redéployer Pages. Aucun nouveau secret, aucun changement de cron. Le flux partenaire MSS v1 (proposé, pas un endpoint DartConnect documenté) reste soumis à un accord de redistribution et à l'adaptation au format effectivement fourni. Voir `LIVE_DARTCONNECT_PARTENAIRE.md`.

## Extension facultative, rétrocompatible du contrat MSS v1

Chaque joueur d'un résultat peut fournir `matchStats`, avec nombres JSON uniquement : `average3`, `first9Average` (0–180), `count180`, `checkoutHits`, `checkoutAttempts`, `legsWon`, `setsWon` (entiers 0–10000), `highestCheckout` (entier 0–170). Les valeurs absentes ou invalides restent absentes ; une paire hits/attempts incohérente est supprimée. Les statistiques ne sont ni estimées ni agrégées en moyennes de tournoi. Les statistiques de matchs terminés sont conservées dans les objets de résultats R2 V2. Le flux peut publier ultérieurement un résultat enrichi sous le même ID. Les archives historiques importées par l'ancien endpoint `results-import` ne reçoivent pas ces champs dans ce patch.

`structures` (facultatif, 100 objets par snapshot) : chaque objet a `country` (ISO 2 majuscules), `season` (année explicite correspondant à l'année de sélection MSS, non au millésime marketing), `competition` (nom exact), `sourceUrl` (HTTPS DartConnect), `tables` et `bracket` au format MSS officiel existant (voir `LIVE_SPORTS_FOURNISSEURS_STRUCTURES_V270.md`). Les champs `sport`, `sourceName`, `matches` sont imposés côté serveur. Exemple fictif :

```json
{"country":"FR","season":"2026","competition":"Tournoi exemple","sourceUrl":"https://tv.dartconnect.com/","tables":[{"name":"Poule A","rows":[{"position":1,"name":"Joueur A","played":3,"won":3,"points":6}]}],"bracket":[{"id":"final","name":"Finale","order":2,"matches":[{"id":"m2","participantA":"Joueur A","participantB":"Joueur B","scoreA":6,"scoreB":3,"status":"finished","nextMatchId":null}]}]}
```

Les liens de progression sont validés par le parseur officiel existant. Les scores de tableau non terminés ne sont pas affichés ; le direct continue à utiliser le flux de matchs horodaté de P1. Les structures sont enregistrées pendant la synchro `recent` dans une branche R2 dédiée `dartconnect-partner/sports-live-official/v1/...`, sans écraser les imports fédéraux manuels, qui restent prioritaires. La date de publication du snapshot est conservée. Un snapshot plus ancien ne remplace pas un plus récent en R2. Lecture possible sans clé partenaire. Un tableau ne devient pas officiel du seul fait que MSS dispose de scores.

## UI / limites

Fiche compétition DARTS : onglet Stats, recherche joueur/tour, 40 matchs par page, données côte à côte, détail repliable sur les cartes fournisseur, lien vers le match lorsque fourni. Les autres sports conservent leurs onglets. Les poules et la phase finale utilisent les composants existants. Le code pays ISO est transmis séparément du libellé pour respecter l'identité du pays et les anciens imports. Les résultats archivés DartConnect sont consultés par année et code pays (jusqu'à 5000 candidats, 12 mois ; mention archives partielles si nécessaire). Aucun faux résultat injecté. L'identité de compétition reste nom exact/pays/année : deux catégories homonymes dans une même année peuvent nécessiter un identifiant d'édition fournisseur lors de la prochaine étape. Pas de garantie de couverture mondiale avant validation du flux réel ; pas de données de production testées ni de build complet de l'application ici.

## Test local

`node --experimental-global-webcrypto tools/test-live-dartconnect-details.mjs`
`node --experimental-global-webcrypto tools/test-live-dartconnect-partner.mjs`
`node --experimental-global-webcrypto tools/test-live-darts-sync-route-v254.mjs`

Cas fictifs : statistiques valides/invalides, zéro explicite, deux matchs distincts, lien de progression valide/invalide, score live non archivé, isolation pays/année, récupération des scores et structures R2 après déconnexion.
