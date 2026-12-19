# MSS Music Connect P25 — installation intégrée (V7(54)(2))

## Intégration du patch
Ce ZIP est cumulatif P24 + P25, exclusivement basé sur Darts-Counter-V7(54)(2). Il remplace P24. Copier les fichiers en conservant leurs chemins, ou appliquer le fichier Git .patch (pas les deux). Les passerelles Android et Windows et les services directs sont préservés.

## Expérience utilisateur
- Dans le centre de contrôle, le module « Détection automatique » reste unique. Si la passerelle navigateur manque, MSS sélectionne le lien officiel correspondant à Chrome, Edge ou Firefox (lorsqu'il est configuré).
- Le bouton « INSTALLER ET ACTIVER MUSIC CONNECT » ouvre la fiche officielle dans un nouvel onglet. Le navigateur impose la confirmation de l'utilisateur. Aucune installation silencieuse, aucun contournement des permissions.
- Après installation, l'extension injecte uniquement son pont dans les onglets MSS officiels déjà ouverts. Elle ne lit aucun morceau au moment de l'installation. MSS sonde le pont existant ; l'intention d'activer enregistrée par le clic explicite est valable 15 minutes et consommée une seule fois. Sans cette intention, l'installation n'active pas automatiquement la lecture (un choix ON déjà mémorisé reste valable). OFF retire les métadonnées et annule l'intention restante.
- En l'absence de fiche officielle, le module indique honnêtement que la publication est en attente. Le téléchargement ZIP pilote est replié dans « Autres solutions / test DEV ». Sur Android/iOS, pas de lien d'installation PC.
- StackBlitz : l'autorisation de l'origine DEV reste explicite via le popup de l'extension, sur un aperçu ouvert dans un onglet séparé. Ce n'est pas encore une autorisation universelle des URL DEV. Le module reste détecté après rechargement sur l'origine accordée.
- L'extension lit seulement les métadonnées des onglets musicaux compatibles du même navigateur ; pas les logiciels externes. Windows natif / Android restent nécessaires pour la détection système.

## Publication — une fois par le responsable de MSS, pas par les utilisateurs
Les ZIP de soumission sont livrés séparément (manifest.json à leur racine). La version est 0.3.1 ; icônes issues du logo Windows existant, déclaration Firefox de non-transmission externe par l'extension. Aucune nouvelle permission d'accès aux sites.

1. Chrome Web Store : https://chrome.google.com/webstore/devconsole/ — soumettre le ZIP Chromium et compléter les informations, images et déclarations requises. Edge Add-ons : https://partner.microsoft.com/dashboard/microsoftedge/ — même paquet Chromium, fiche propre à Edge. Firefox : https://addons.mozilla.org/developers/ — soumettre le ZIP Firefox pour revue/signature. Ces plateformes peuvent demander des informations complémentaires et un compte éditeur. Aucun compte n'a été créé et aucune soumission n'a été faite ici.
2. Après approbation, copier les trois véritables URL de fiches dans `src/lib/musicConnectInstall.ts` (`MUSIC_CONNECT_STORE_URLS`). Les valeurs sont volontairement vides tant que la publication n'est pas confirmée ; validation stricte HTTPS/hôte/chemin. Aucun lien factice. Puis redéployer MSS normalement.
3. Vérifier depuis la page publique : clic installer/activer, confirmation navigateur, retour MSS, extension détectée et ON, lecture d'un morceau YouTube, changement de titre, OFF. Tester aussi le mode DEV, puis Android et Windows.

## Description de confidentialité pour les fiches (à valider lors de la soumission)
Music Connect lit localement le titre, artiste, album, état de lecture et URL de jaquette des lecteurs web compatibles, et les communique uniquement aux pages MSS autorisées dans le navigateur. Les demandes de métadonnées partent de MSS quand l'interrupteur est ON. Pas d'enregistrement audio, de capture d'écran, d'accès aux mots de passe, de transmission des métadonnées par l'extension à un serveur, ni d'historique musical. Les onglets privés sont exclus du nouvel adaptateur universel. MSS peut charger l'illustration depuis les CDN autorisés. Les autorisations facultatives DEV sont accordées explicitement par l'utilisateur. Les permissions de sites musicaux sont nécessaires à la lecture des métadonnées. Les autres fonctionnalités et politiques de confidentialité de MSS sont distinctes.

## Vérifications réellement effectuées
- 19 suites Music Universal P1–P25 (numéros disponibles dans le projet), cinq suites Bandcamp, Deezer P17.2, garde-fou HMR et rendu TOPNAV : 27 scripts réussis avec Node 22 + TypeScript.
- Test P25 : détection du navigateur, validation des URL de boutiques, aucune URL inventée, intention explicite/expirante, isolation des appareils natifs, injection simulée des onglets MSS après installation. P24 teste également le passage OFF → ON après la réponse du pont et le retour OFF.
- Pas de build Vite complet (dépendances non présentes), pas de test réel en boutique, pas de validation sur un navigateur utilisateur ou un téléphone. La certification et la publication restent à faire ; le ZIP de soumission n'est pas un installateur signé. Aucune promesse de compatibilité réelle avec tous les sites musicaux.
