# LIVE SPORTS — DartConnect (base Darts-Counter-V7(24))

## Mise en service

1. Fusionner les fichiers du patch dans le projet, sans remplacer les autres fichiers.
2. Demander à customerservice@dartconnect.com une clé API **et** les droits écrits de redistribution dans MSS : catalogue international (y compris ligues/clubs), résultats, direct, tableaux et statistiques. La documentation publique précise que l'API est en accès limité et que la liste de tournois concerne les tournois accessibles au compte : https://public-api.dartconnect.com/tournaments. Les conditions d'utilisation interdisent l'extraction automatique non autorisée : https://www.dartconnect.com/members/terms-of-use/.
3. Cloudflare Pages > projet MSS > Settings > Variables and Secrets (Production, et Preview si nécessaire) : configurer `DARTCONNECT_API_KEY` en secret pour le calendrier officiel. Ce secret n'est jamais envoyé au navigateur.
4. Seulement après accord et livraison d'un flux compatible : `DARTCONNECT_PARTNER_FEED_URL` (HTTPS, domaine dartconnect.com ou sous-domaine autorisé) et `DARTCONNECT_PARTNER_FEED_TOKEN` en secret. Le contrat ci-dessous est **proposé par MSS**, non une API DartConnect existante. Si le fournisseur propose un autre format ou domaine, adapter le connecteur après réception des spécifications. Aucune URL de flux réelle n'est inventée. Les redirections ne sont pas suivies.
5. Redéployer Pages. Conserver le binding `USER_DATA_BUCKET` et `LIVE_OFFICIAL_INGEST_TOKEN`. Si le Worker cron V254 existe déjà, aucune modification de sa configuration n'est nécessaire : son appel `POST /api/sports-live/darts/results-sync` mode recent toutes les six heures collecte maintenant aussi DartConnect. Le rattrapage automatisé DartsAPI reste inchangé. Sans le Worker, déployer `wrangler.live-darts-sync.toml` selon `LIVE_DARTS_V254_ARCHIVES_CRON.md`.
6. Ouvrir LIVE > DARTS > RÉSULTATS, filtre Source DartConnect. Tester le pays FR puis une compétition régionale, vérifier les résultats réels avec le fournisseur. La Coupe de Ligue Sud-Est 2027 (28–29/11/2026) est le cas d'acceptation demandé, pas une donnée préchargée.

## Contrat JSON partenaire MSS v1 (exemple fictif, uniquement documentation)

```json
{
  "source": "dartconnect", "schemaVersion": 1,
  "generatedAt": "2026-11-28T15:30:00Z",
  "results": [{"id":"unique-match-1","competition":"Tournoi exemple","playedOn":"2026-11-28","round":"Finale","winner":{"name":"Joueur A","score":6},"loser":{"name":"Joueur B","score":3},"competitionMeta":{"countryCode":"FR","countryName":"France","continent":"Europe","family":"regional","level":"amateur","regionLabel":"Sud-Est"},"sourceUrl":"https://tv.dartconnect.com/"}],
  "fixtures": [], "live": [], "events": []
}
```

- `results`: ID stable obligatoire, compétition, date ISO, vainqueur/perdant et deux scores entiers non négatifs distincts; ne pas envoyer de résultat nul/forfait non chiffré. Deux IDs distincts conservent deux matchs. `round` est le tour réel publié.
- `fixtures` et `live`: ID stable identique à celui du futur résultat, `competition`, `startsAt`, `players` (exactement 2 noms, scores numériques obligatoires en direct), métadonnées et lien source. Le direct exige `generatedAt` ISO récent (5 min maximum). `events`: `id` stable de tournoi, `title`, `startsAt`, `status` (live/upcoming/result/info), `dateLabel`, `subtitle`, `competitionMeta`, `sourceUrl`, `watchUrl` optionnel (lien fourni par DartConnect), `resultLabel` optionnel. Une date de tournoi seule n'est jamais une preuve de direct.
- Snapshot borné à 5000 résultats, 1500 rencontres à venir, 500 matchs live, 1500 événements ; avertissement si dépassé. Pour l'archivage, maximum 24 mois distincts par collecte, puis lots historiques autorisés via la route existante `results-import` (1000 résultats par lot, `rightsConfirmed=true`, jeton d'ingestion). Les archives V2 sont partitionnées par mois/source, et les recherches sont paginées. Les scores sont conservés après déconnexion du fournisseur dans R2.
- L'API publique consulte au maximum 5 pages de 100 par requête de calendrier (fenêtre -30/+90 jours, et tournois actifs aujourd'hui séparément), plus UKDA. Pas d'exhaustivité garantie. Les dates de tournois publiques sont affichées comme dates sans heure confirmée.
- Les matchs du flux partenaire sont disponibles dans les vues de compétition par nom exact + pays et année si fournis. La route existante d'import de tableaux/classements autorisés peut être utilisée séparément. Pas de nouveau connecteur de statistiques détaillées, de tableaux complets ou de classements DartConnect dans ce patch ; leur schéma et leurs droits restent à obtenir. Le dédoublonnage entre fournisseurs reste approximatif en l'absence d'un identifiant partagé ; le patch privilégie les IDs DartConnect stables pour ne pas perdre des rematches.

## Vérifications locales

`node --experimental-global-webcrypto tools/test-live-dartconnect-partner.mjs`
`node --experimental-global-webcrypto tools/test-live-darts-sync-route-v254.mjs`
`node --experimental-strip-types tools/test-live-agenda-v274.mjs`

Tests simulés hors réseau : pas de clé de production, ni de test réel DartConnect, ni de build complet/déploiement dans cet environnement.
