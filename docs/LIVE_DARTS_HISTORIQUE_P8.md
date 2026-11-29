# LIVE SPORTS — P8 : collecte historique partenaire et intégrité

Base exacte : Darts-Counter-V7(36).zip. Fusionner les fichiers du patch à la racine, puis redéployer l'application et les Pages Functions ensemble. Le Worker cron et les bindings R2 existants restent inchangés. Aucun changement d'architecture hors LIVE DARTS.

## Développements

- Les résultats renvoyés par les recherches DartsAPI, DartUP et DartConnect alimentent désormais les partitions V2 de leur fournisseur (dans les limites existantes de 24 mois par lot et 25 000 lignes par partition), lorsque R2 et `waitUntil` sont disponibles. Ce mécanisme opportuniste n'est pas un remplacement du cron ni une garantie de persistance : en cas d'échec R2, relancer la collecte protégée.
- Les identifiants de matchs stables des trois fournisseurs et des imports sont prioritaires sur les ressemblances de noms/scores : une correction conserve le même match et deux rematches portant des IDs distincts sont conservés. Les identités inter-fournisseurs ne sont PAS fusionnées automatiquement en l'absence de correspondance certifiée. Les anciens IDs synthétiques ne garantissent pas l'unicité ; la recherche utilise les informations disponibles. Les données déjà perdues dans les anciennes archives ne peuvent pas être reconstruites sans réimport.
- DartUP : les exports tronqués sont signalés ; dates invalides et faux scores booléens sont rejetés ; identifiants de joueurs, nationalité déclarée et statistiques compatibles sont conservés. Les directs nécessitent `generatedAt` horodaté ISO et récent (5 minutes maximum, tolérance future 60 secondes), sinon ils sont masqués. Le flux de scores et les événements restent exploitables sans direct. Les redirections HTTP du flux ne sont plus suivies.
- Protection supplémentaire : une partition JSON R2 illisible n'est plus remplacée silencieusement par une nouvelle collecte ; elle doit être restaurée/traitée par un administrateur.

## Reprise historique DartConnect et DartUP (facultative)

**Ce contrat est une proposition MSS, PAS une API historique publique documentée de DartConnect ou DartUP.** L'accès et le droit de redistribution doivent être obtenus préalablement. Configurer uniquement des URL HTTPS de flux historiques expressément fournis par les partenaires, dans Cloudflare Pages > Variables and Secrets :

- `DARTCONNECT_PARTNER_HISTORY_URL`, sur dartconnect.com ou un sous-domaine ; réutilise `DARTCONNECT_PARTNER_FEED_TOKEN`.
- `DARTUP_PARTNER_HISTORY_URL`, sur dartup.fr ou un sous-domaine ; réutilise `DARTUP_PARTNER_FEED_TOKEN`.

Si le format, domaine ou mécanisme d'authentification fourni est différent, adapter le connecteur avec la documentation du partenaire. Ne pas renseigner le site HTML public. Les URL sont exclusivement définies côté serveur ; aucun paramètre utilisateur ne peut choisir l'hôte. Aucun jeton ou curseur n'apparaît dans l'audit public. Aucun secret supplémentaire n'est requis pour les collectes déjà existantes.

Requête administrateur (secret d'ingestion existant, jamais côté navigateur) :

```sh
curl --fail-with-body -X POST "$LIVE_SYNC_TARGET/api/sports-live/darts/results-sync" \
  -H "Authorization: Bearer $LIVE_OFFICIAL_INGEST_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"mode":"partner-repair","source":"dartconnect","period":"2024-08"}'
```

Pour DartUP utiliser `source:"dartup"`. Le serveur transmet `from`, `to`, `limit=1000` et éventuellement le curseur opaque au fournisseur. Une réponse attendue (exemple fictif) :

```json
{"source":"dartconnect","schemaVersion":1,"period":"2024-08","nextCursor":null,"results":[{"id":"match-001","competition":"Open exemple","playedOn":"2024-08-10","winner":{"name":"Joueur A","score":6},"loser":{"name":"Joueur B","score":3},"competitionMeta":{"countryCode":"FR","level":"amateur"}}]}
```

Chaque page contient au plus 1000 résultats valides du mois, IDs source stables et distincts obligatoires, `nextCursor` explicitement nul ou chaîne non vide. Réponse : `accepted`, `stored`, `completed`, `nextCursor`. Relancer la même période avec le curseur renvoyé jusqu'à `completed:true`. Conserver le dernier curseur confirmé ; sur erreur, réessayer ce même lot après correction. Une page invalide est refusée, pas de passage automatique à la page suivante. Le dernier état par fournisseur apparaît dans COUVERTURE (les compteurs de reprise concernent la dernière page, non un cumul historique). Une fin de pagination ne prouve pas l'exhaustivité mondiale. Aucun nouveau cron partenaire n'est activé : la reprise mensuelle est administrée manuellement jusqu'à validation du flux réel et de ses quotas. Les archives sont consultables même si le fournisseur est ensuite déconnecté.

Les fédérations, clubs et autres fournisseurs autorisés peuvent toujours utiliser `results-import` (voir documentation V253/V254). P8 ne prétend pas avoir connecté de nouvelle source externe réelle, ni importé de résultats de production. Pas de scraping de DartConnect/DartUP, pas de nouveau logo téléchargé, pas de fusion intersources spéculative.

## Tests

`node tools/test-live-darts-history-p8.mjs` + tests P1/P2/P3/P4/P5/P6/P7 et archivage V254. Fixtures locales uniquement. Compilation complète, rendu sur appareil, accès de production, quotas et autorisations non vérifiés. Les deux libellés de configuration historique ajoutés à l'audit sont en français.
