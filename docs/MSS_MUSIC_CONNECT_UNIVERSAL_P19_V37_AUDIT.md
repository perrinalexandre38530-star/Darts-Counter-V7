# MUSIC CONNECT UNIVERSAL — P19-V37

Correctif reconstruit uniquement sur `Darts-Counter-V7(37).zip` (racine du projet). Ne pas réappliquer P18 ni P19 précédent par-dessus ce patch. Remplacer les fichiers aux chemins indiqués dans le ZIP, puis effectuer le déploiement habituel Cloudflare Pages avec Pages Functions.

## Audit et corrections

- V7(37) contient déjà P18 : le relais AudD utilise `redirect: 'manual'`, filtre les redirections, conserve les erreurs API et reçoit le WAV de Chrome. Ne pas écraser ces corrections. Seule la révision de diagnostic est ajoutée au relais ; les quotas, la clé et la date de fin d'essai ne changent pas.
- `desktop-download.ts` utilisait encore `redirect: 'error'`, incompatible avec l'ancien mode Workers déjà identifié dans P18. Utilise désormais `manual` et refuse toute redirection. Conserve la validation stricte de l'asset GitHub, le numéro de version et l'indication de pilote non signé. Pas de cache HTTP sur le diagnostic.
- Les deux endpoints exposent la révision `P19-V37` (en-tête `X-MSS-Music-Revision`, ainsi que JSON de disponibilité GET). Le POST conserve le contrat JSON précédent. Le centre de contrôle distingue le statut HTTP du relais MSS de celui d'AudD et affiche le code/stade fournisseur s'il existe, la révision et le CF-Ray si fourni. Aucun jeton ni message brut du fournisseur n'est affiché.
- Le service worker ignore les deux URL de diagnostic musical même lorsqu'elles sont ouvertes comme documents. Avant : une navigation directe vers une réponse JSON pouvait être enregistrée comme `/index.html` par le cache offline. Aucun changement de politique pour les autres routes ni purge des données locales.
- Les modes manuel/automatique, la capture WAV, la détection du silence, la limite de cinq analyses, l'activation Cloudflare, les budgets (20/jour global, 12/jour/client, 250 total) et le cutoff `2026-12-28T00:00:00Z` restent identiques. Aucun appel payant supplémentaire ni relance automatique après erreur fournisseur.
- Les passerelles Android/Windows, les paramètres OAuth, les règles de disponibilité des fournisseurs (YouTube sélectionnable, Deezer grisé), le lecteur Bandcamp, le CSS et les dimensions de topnav ne sont pas modifiés. Le seul changement dans NavigationBackgroundMusic est le libellé de version.

## Contrôles effectués

Node 22.16.0, TypeScript global ; tests ciblés lancés avec `NODE_PATH=$(npm root -g)` et `node --experimental-strip-types` :
- 13 suites Universal P1/P2/P3/P4/P5/P6/P8/P9/P10/P13/P15/P17/P19 (dont 49 + 144 scénarios Java, SQLite locale, relais/lecteurs/navigateurs simulés). P8 attendait encore `redirect:error` : assertion mise à jour pour exiger `manual`, sans retirer les garde-fous.
- 5 suites Bandcamp P16.3 à P16.7 ; guard music ; topnav P4.1 (rendu simulé) ; header P4.1 (1476 combinaisons) ; SW offline V206 ; connexions de comptes et contrat navigation musique. Total : 24 suites/contrôles passés sur 26 exécutés dans cette série.
- `test-global-topnav-p1.mjs` et `test-mss-music-topnav-p2.mjs` échouent de façon identique sur l'archive V7(37) intacte : assertion ancienne sur `hidden={!open}` et résolution de module sans extension. Non masqués et non modifiés.
- TypeScript strict des deux fonctions API : OK. Transpilation des modules React concernés : OK. Build Vite complet non exécuté : `npm ci --offline` échoue car Zustand 5.0.11 est absent du cache local. Compilation native et reconnaissance AudD réelle non exécutées.

## Validation après déploiement

1. Ouvrir normalement MSS ; le pied du bloc musique doit afficher `P19-V37` et le module web la même révision serveur. Vérifier si nécessaire les deux URL :
   - https://multisports-scoring.pages.dev/api/music/recognize
   - https://multisports-scoring.pages.dev/api/music/desktop-download
   Le JSON GET doit contenir `revision: P19-V37`. `ready` ne teste pas le jeton auprès d'AudD ; seul un POST audio réel peut valider la reconnaissance.
2. Dans la page publique, sélectionner le mode manuel, partager l'onglet musical en cours de lecture. En cas d'échec, le centre de contrôle affiche le statut du relais, le stade AudD et le CF-Ray si disponibles. Pas de modification de Cloudflare ni du token.
3. Le suivi automatique utilise la même capture après consentement et reste limité par le quota actuel. La version native utilise les sessions système sans AudD.

Au moment de la vérification publique, la requête GET AudD a expiré et le téléchargement Windows indiquait `unavailable`, bien que la publication Windows 0.2.3 ait été constatée au tour précédent. Pas de déploiement ni d'appel AudD réel effectué avec ce patch. Le fonctionnement complet n'est pas encore validé.
