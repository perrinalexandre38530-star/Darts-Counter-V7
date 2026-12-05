# Challenge ONLINE — P6

Base : Darts-Counter-V7(15).zip.

TRIPLE IMPACT — PERSONNALISÉ : édition des trois phases dans une modale à étapes, avec jusqu'à 10 cibles distinctes par phase, 1–10 touches (dans la limite du bloc) et 3–24 fléchettes de précision par cible, par multiples de 3. Les doubles utilisent le même seuil de touches. Finishes Double Out réalisables en trois fléchettes. Les trois presets historiques restent inchangés.

ADAPTATIF : sélection SOLO, génération à partir des 30 dernières séances détaillées de joueur (parmi les 100 dernières séances Challenge), en excluant les journaux partiels et les parcours incomplets. Chaque cible est classée par rapport réussites / tentatives réelles; les cibles sans échantillon suffisant sont complétées avec les cibles classiques. Les finishes utilisent le nombre de sorties réussies divisé par les fléchettes réellement lancées. Si aucune séance complète n'est disponible, le système demande une première séance, sans inventer des statistiques. Le parcours généré reste modifiable et est figé au moment de la validation.

ONLINE : clé canonique `arcade-triple-impact-v2-custom-<précision>_<doubles>_<finishes>_<touches>_<bloc>`; listes séparées par des points. La clé encode les règles effectives, que le parcours soit édité manuellement ou généré. Les anciens classements V1 sont conservés sans changement. La publication, le partage, les défis et les relectures utilisent le même moteur de validation. Les performances comparables dans les archives sont filtrées par clé de règlement. L'adaptation ne modifie pas les règles au cours du jeu.

Déployer le frontend ET les fonctions Cloudflare (imports du moteur partagé). Aucune migration D1 additionnelle pour P6.

Tests : `node --experimental-strip-types tools/test-challenge-online-p6.mjs`, `tools/test-challenge-online-duels.mjs`, `tools/test-challenge-triple-impact.mjs`, `tools/test-challenge-online-p4.mjs`, `tools/test-challenge-online-p5.mjs`. Tests API D1 SQLite et R2/auth simulés. Build et rendu réel non validés ici.

Limite : les 7 exercices historiques classables mais non rejouables via les défis et les 5 modes dépendant des adversaires/équipes ne sont pas modifiés dans ce patch. Leurs contrats de jeu doivent être traités séparément.
