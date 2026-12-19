# MSS Music Connect — P24 / V7(54)(2)

## Intégration
Patch construit exclusivement depuis `Darts-Counter-V7(54)(2).zip`. Copier les fichiers du ZIP à la racine du projet en conservant leurs chemins, ou appliquer le `.patch` Git équivalent (pas les deux). Le ZIP de l'extension autonome est aussi fourni dans `public/music-connect/mss-music-connect-pc.zip` et téléchargeable dans le centre de contrôle sur ordinateur. Le paquet source n'a pas été publié sur les boutiques d'extensions.

## Fonctionnement
- Le moteur commun utilise d'abord les passerelles natives Windows/Android, puis l'extension du navigateur quand elle répond. Les hooks restent appelés sans condition ; le garde-fou Vite force un rechargement complet des modules concernés en DEV.
- Un seul interrupteur ON/OFF. L'extension est sondée sans métadonnées tant que OFF. ON déclenche la lecture locale des métadonnées toutes les 2 secondes environ lorsque MSS est visible. Le choix ON est mémorisé par origine dans le navigateur. OFF efface immédiatement le morceau affiché ; une réponse tardive ne peut pas le rétablir.
- Les sites autorisés utilisent `navigator.mediaSession.metadata` et l'état des éléments audio/vidéo ; YouTube standard dispose d'un secours sur le titre de la vidéo quand les champs sont absents ou non séparés. Les images HTTPS sont limitées aux CDN connus et les paramètres d'URL sont retirés. Pas d'enregistrement audio, d'OCR, de requête AudD, de lecture des cookies, d'historique ou de mots de passe dans le nouvel adaptateur. Les onglets privés sont exclus.
- Chrome/Edge : charger le dossier `chromium` de l'extension en mode développeur pour le pilote. Firefox : charger `firefox/manifest.json` via about:debugging pour le pilote temporaire. Recharger MSS. Le site public est relié automatiquement ; pour StackBlitz, ouvrir une fois son aperçu dans un onglet séparé et cliquer sur « Relier MSS / aperçu DEV » dans l'extension. L'autorisation est limitée à l'origine choisie et la liaison persiste pour cette origine. En cas de nouvelle URL StackBlitz, autoriser celle-ci de nouveau.
- Les intégrations musicales directes, les passerelles natives et les solutions de secours web sont conservées. YouTube reste actif ; la connexion directe Deezer reste grisée. L'extension peut néanmoins lire les métadonnées d'un onglet Deezer compatible. Ni Cloudflare ni les clés ni les sauvegardes ni les modes de jeu ne sont modifiés.

## Tests effectués
- 18 suites Music Universal (P1, P2, P3, P4, P5, P6, P8, P9, P10, P13, P15, P17, P19, P20, P21, P22, P23 et P24) réussies. Les tests incluent les simulations des passerelles, la logique de quotas, le cycle ON/OFF, la sélection stable, les autorisations et le format des métadonnées.
- P17.2 Deezer PC : ancien protocole et poller conservés ; tests réussis. Les assertions de permissions ont été adaptées à la liste élargie, sans permission obligatoire `<all_urls>`.
- Garde-fou HMR : 36 cas simulés, réussite. Cinq suites Bandcamp réussies (les deux premières avec `node --experimental-strip-types`). Test de rendu TOPNAV P4.1 réussi. Syntaxe JS des scripts d'extension vérifiée.
- Nouveau test reproductible : `node tools/test-music-universal-p24.mjs` avec TypeScript disponible. Il vérifie la séparation artiste/titre, la priorité, les origines, les autorisations DEV, les réponses tardives, le OFF, la perte/reprise de la liaison et la préférence native.

## Limites / non validé
Le navigateur Chromium de l'environnement a bloqué les navigations de test (ERR_BLOCKED_BY_ADMINISTRATOR), y compris le banc local. Le fonctionnement dans Chrome, Edge, Firefox, StackBlitz et sur les vrais sites de musique n'est donc pas encore validé. La compilation complète Vite et les tests natifs sur appareils réels n'ont pas été exécutés (dépendances complètes indisponibles). Les tests ci-dessus ne garantissent pas l'absence de toute régression.

L'extension ne peut voir que les onglets compatibles du même navigateur, pas les logiciels externes. Le support de chaque plateforme musicale dépend de la présence effective des métadonnées. Une installation pilote et une autorisation initiale sont nécessaires ; la distribution publique en boutique et la passerelle Windows pour les applications externes depuis la version web restent à finaliser. Ne pas considérer cette étape comme une validation de production.
