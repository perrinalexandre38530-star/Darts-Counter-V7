# LIVE SPORTS — Fléchettes — P4 Répertoire

Base : Darts-Counter-V7(28).zip. Copier les fichiers du patch à la racine du projet en conservant les chemins.

Accès : LIVE SPORTS > Fléchettes > Résultats > Répertoire. Onglets compétitions, fédérations/circuits, ligues, clubs, favoris. Les compétitions sont indexées par source, nom, pays, région et année civile des rencontres, sans fusion entre fournisseurs. Les événements sans identifiant de compétition commun sont regroupés uniquement sur ces mêmes champs. L'index historique sans source est présenté comme tel. Les compteurs sont ceux des données chargées, non un décompte mondial. La recherche d'archives réutilise les filtres existants (nom, source, pays, année ; la région n'est pas un filtre serveur). Les liens vers les joueurs relancent une recherche par nom et source ; les profils P3 distinguent les identifiants.

## Métadonnées facultatives de l'export partenaire MSS v1
Ce contrat MSS est à convenir avec les fournisseurs ; il ne s'agit pas de champs documentés par l'API publique DartConnect. Pas de nouvelle variable Cloudflare.

Dans `competitionMeta.organizations`, ajouter uniquement les organismes déclarés liés à la compétition. Dans `winner.organizations`, `loser.organizations` ou `players[].organizations`, ajouter uniquement les clubs déclarés pour ce participant au moment du match. Exemple fictif :

```json
{"competitionMeta":{"countryCode":"FR","organizations":[{"kind":"league","id":"league-123","name":"Ligue exemple","countryCode":"FR","regionLabel":"Sud-Est"}]},"winner":{"name":"Joueur A","score":6,"organizations":[{"kind":"club","id":"club-456","name":"Club exemple","countryCode":"FR"}]}}
```

`kind` : federation, league, club ; `name` requis ; `id`, `countryCode`, `regionLabel`, `logoUrl`, `websiteUrl` facultatifs. Maximum 32 références par objet. URL HTTPS sans identifiants, limitée au domaine du fournisseur (ou au domaine de la source pour results-import). Les logos hors domaine sont écartés ; aucun logo générique n'est présenté comme officiel. Les références de club sur les participants ne constituent pas un effectif de licenciés. Les joueurs des ligues/fédérations sont des participants observés, pas des membres confirmés. Les identifiants sont propres à leur fournisseur. Sans ID, l'identité par nom/pays/région peut rester ambiguë.

Compatible avec l'export autorisé DartConnect et DartUP ainsi que l'import autorisé results-import. Les champs facultatifs restent dans les résultats R2 V2. Les affiliations anciennes absentes de la source ne sont pas reconstruites. Catalogue MSS : liens vers organismes et circuits, sans prétendre que les scores ou les affiliations ont été importés. Les favoris sont locaux à l'appareil ; un favori hors des pages chargées est conservé mais sa fiche nécessite le rechargement des données.

## Validation
- `node tools/test-live-darts-organizations-p4.mjs`
- `node tools/test-live-dartconnect-details.mjs` (étendu : métadonnées et persistance R2)
- `node tools/test-live-darts-player-directory-p3.mjs`

Tests simulés et transpilation, pas de build Vite complet, de validation visuelle appareil ni de flux partenaire réel. Libellés nouveaux en français ; traduction à compléter. Déployer les Pages Functions et l'application ensemble. Les autorisations partenaires restent nécessaires. Aucun déploiement effectué par le patch.
