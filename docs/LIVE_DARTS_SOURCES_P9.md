# LIVE SPORTS — P9 : extension mondiale des sources Darts

Base : Darts-Counter-V7(39)(1).zip. Le catalogue passe de 61 à 76 références. Les 15 nouvelles références sont des sites d'organisateurs ou d'associations, PAS des API connectées. Les pages ont été identifiées par recherche web le 29/11/2026 ; aucun accès contractuel ni récupération réelle de scores de production n'a été testé. Les sites électroniques sont identifiés comme tels dans leur description et ne doivent pas être assimilés à une compétition steel-tip.

| ID stable | Pays | Page de référence |
|---|---|---|
| hu_darts | HU | https://adatbank.magyardarts.hu/mdl/results |
| sk_steel_darts | SK | https://www.slovaksteeldarts.sk/novinky/ |
| lv_darts | LV | https://www.latviadarts.com/lv/tournaments |
| lt_darts | LT | https://www.dartsfederacija.lt/ |
| mt_darts | MT | https://mdaarena.com/public |
| cy_nicosia | CY | https://www.nda.com.cy/ |
| ke_darts | KE | https://www.kenyadarts.co.ke/ |
| za_darts | ZA | https://www.dartssa.org/ |
| hk_darts | HK | https://www.dartory.com/en/organisation/hkda/announcement |
| my_mido | MY | https://midoofficial.org/ |
| ar_dardos | AR | https://app.dardosargentina.com.ar/ |
| us_nda | US | https://ndadarts.com/events/regional-tournaments/ |
| nz_canterbury | NZ | https://www.darts.org.nz/results.html |
| idf_soft | International | https://www.idfdarts.org/news/categories/competition |
| the_world_soft | International | https://www.darts-theworld.com/en/result/ |

Les filtres SOURCES exposent toutes les régions existantes, y compris l'Afrique. En mode recommandé, une recherche textuelle parcourt le catalogue mondial (sans accents), sans masquer un pays non recommandé. Les pays explicitement référencés sont repris dans le répertoire et dans les sélecteurs de résultats. Les sources P9 sont marquées « annuaire / flux non connecté ».

## Recherche et collecte

Les recherches éditoriales RSS existantes incluent 15 requêtes ciblées ; en mode normal, deux tournent quotidiennement à budget de requêtes mondial constant (7), en mode approfondi les 15 entrent dans le plan Google. Les titres issus de ces requêtes ciblées sont traités comme des actualités, pas comme des matchs officiels ni des directs. L'ancien mécanisme de recherche reste en place. Il ne s'agit pas d'une API ni d'une garantie d'indexation : les moteurs RSS peuvent omettre des résultats ou des portails dynamiques.

## Import d'un export fédéral autorisé

Outil local Node.js (22 recommandé), sans dépendance additionnelle : `tools/import-live-darts-federation-p9.mjs`. Il accepte un JSON déjà obtenu avec les droits de réutilisation et de publication. Il n'effectue aucune extraction du site d'origine. Le mode par défaut est une validation locale sans envoi. Exemple strictement fictif de FORMAT, à ne jamais envoyer tel quel :

```json
{
  "schemaVersion": 1,
  "sourceId": "hu_darts",
  "sourceName": "Magyar Darts Szövetség",
  "sourceUrl": "https://adatbank.magyardarts.hu/mdl/results",
  "countryCode": "HU",
  "countryName": "Hongrie",
  "level": "amateur",
  "results": [
    {
      "id": "EXEMPLE-FICTIF-001",
      "playedOn": "2026-01-01",
      "competition": "EXEMPLE FICTIF - NE PAS IMPORTER",
      "round": "Finale",
      "winner": {"id":"p1","name":"Exemple A","score":4,"matchStats":{"average3":72.3}},
      "loser": {"id":"p2","name":"Exemple B","score":2}
    }
  ]
}
```

1. Remplacer l'exemple par des résultats réels dont la publication dans MSS est autorisée. Garder un ID stable par match chez le fournisseur et une date ISO `YYYY-MM-DD`. Conserver le nom exact du fournisseur affiché dans l'annuaire pour le filtre MSS. Les statistiques absentes restent absentes. Aucun match nul (format winner/loser) n'est importé.
2. Validation : `node tools/import-live-darts-federation-p9.mjs export.json`.
3. Après déploiement Pages et configuration existante du jeton administrateur : renseigner `MSS_LIVE_BASE_URL` avec l'URL HTTPS MSS (pas le site de la fédération), et `LIVE_OFFICIAL_INGEST_TOKEN` avec le secret serveur existant dans l'environnement local de confiance. Ne pas committer le jeton ni le placer dans le frontend.
4. Envoi volontaire : `node tools/import-live-darts-federation-p9.mjs export.json --send --rights-confirmed`. Les lots sont triés par mois, plafonnés à 1000 résultats et environ 480 ko, avec contrôle de réponse. En cas d'échec, la relance avec les mêmes IDs et dates est possible ; les lots précédemment acceptés peuvent déjà être persistés.
5. Contrôler dans LIVE SPORTS > FLÉCHETTES > RÉSULTATS > COUVERTURE et rechercher le fournisseur/pays/année. Les résultats sont archivés en R2 V2 dans `partner-<sourceId>`.

L'import existant exige désormais un ID de match non vide (120 caractères max), refuse les dates calendaires invalides et les dates futures, et borne le sourceId à 56 caractères (préfixe R2 inclus dans la limite de 64). Le script impose une date sans heure et un sourceId minuscule ; les anciennes requêtes serveur avec une date horodatée restent acceptées, mais conserver exactement la même date/ID pour les corrections. Les anciens imports sans ID ne sont pas migrés automatiquement. Les statistiques et IDs joueurs explicitement transmis sont conservés. Le serveur renvoie le nombre rejeté : un HTTP 200 peut contenir un lot partiellement accepté. Aucun nouveau secret Cloudflare n'est nécessaire ; le jeton d'ingestion déjà prévu et USER_DATA_BUCKET sont requis pour les imports réels.

## Vérification

`node tools/test-live-darts-world-p9.mjs` et `node tools/test-live-darts-sync-route-v254.mjs` : données simulées uniquement. Régressions P1–P8 exécutées. Transpilation syntaxique TS/TSX, pas compilation intégrale ni test sur appareil. Aucune nouvelle API partenaire authentifiée, aucune donnée réelle ajoutée à la production, aucun logo officiel téléchargé. P10 traitera la banque de logos distinctement.
