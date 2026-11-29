# LIVE SPORTS — P10 : registre visuel et cache

Base : Darts-Counter-V7(43).zip. Appliquer les fichiers du patch à la racine puis redéployer le frontend et la Pages Function `/api/sports-live`. Aucun nouveau secret ni binding obligatoire. Le cache binaire mutualisé utilise `USER_DATA_BUCKET` si déjà configuré. Aucune migration des résultats ou suppression des anciens objets R2.

## Provenance et droits

Deux références de marques sont enregistrées dans `src/sportsLive/liveLogoBank.ts` après consultation de la page de téléchargement officielle : https://www.dartconnect.com/assets/ (DartConnect et DCTV). Ce sont des marques de fournisseurs, pas des logos de tournois ni une indication de retransmission. Vérifier que leur utilisation dans MSS respecte les conditions d'utilisation applicables. Les images ne sont pas redistribuées dans le ZIP. Le logo exact du tournoi, de la ligue ou du club est pris dans les métadonnées publiées par le partenaire lorsque leur utilisation est autorisée. Aucune collecte automatique de logos par scraping ni droit d'exploitation déduit de la disponibilité publique. Pour les autres fédérations, les références existantes P9 sont conservées ; aucun nouveau logo fédéral non vérifié n'est déclaré comme officiel.

Les champs `competitionMeta.logoUrl`, `competitionMeta.logoPageUrl`, `organizations[].logoUrl`, `players[].logoUrl` et `broadcast: {name, logoUrl?, watchUrl?}` restent distincts. DartConnect/DartUP conservent les logos déclarés sur leurs domaines déjà autorisés ; une URL d'image sur un autre CDN doit être validée dans le cadre de l'accord fournisseur. Une diffusion doit être explicitement déclarée ; `watchUrl` seul ne permet pas de déduire une chaîne. Les informations de diffusion disponibles peuvent être conservées dans le cache local, indépendamment de `raw`.

L'association entre lignes des fléchettes se fait sur le nom exact, le fournisseur, le pays, la région et l'année de la date ; en cas de conflit de logos, aucun logo n'est propagé. Les nouvelles réponses DartConnect ne passent plus par les heuristiques de recherche IA ou la substitution d'un logo générique PDC/WDF. Les données anciennes déjà enregistrées peuvent néanmoins comporter des logos hérités ; aucun effacement destructif des archives n'est réalisé.

## Cache et interface

- Nouveau namespace `sports-live/logos-v2/<sha256 de l'URL normalisée>` : une même image raster est partagée entre sports et écrans, indépendamment de la langue.
- HTTPS, noms d'hôtes publics syntaxiquement valides, redirections contrôlées, taille limitée à 5 Mo (lecture par flux), vérification de signatures PNG/JPEG/GIF/WebP/AVIF, `nosniff` et CSP sandbox. Les contrôles ne constituent pas une validation DNS complète. Les SVG distants restent chargés comme images externes, non servis sur l'origine MSS. Pas de préchargement massif.
- Les cartes du direct et des résultats affichent le logo de compétition ou un drapeau/initiales. Les marques de clubs fournies remplacent les avatars génériques lorsque disponibles. L'agenda réutilise les mêmes références et conserve un filigrane discret. Un diffuseur absent n'est jamais inventé.
- Si l'origine ne répond pas, un cache raster valide peut encore être servi ; sinon l'interface utilise un secours. Les anciens objets R2 ne sont pas relus par le nouveau proxy. Pas de purge automatique des anciens logos ni de politique de rafraîchissement périodique à ce stade.

## Tests

`node tools/test-live-logo-bank-p10.mjs` : identité, conflits, URLs, signatures raster, taille, redirections, clé de cache, diffusion et transpilation. Suites P1–P9 et Agenda V273/V274 exécutées localement. Les données partenaires sont simulées, la compilation de production et le rendu sur appareil n'ont pas été vérifiés. Aucun flux réel ni contenu R2 de production n'a été modifié.
