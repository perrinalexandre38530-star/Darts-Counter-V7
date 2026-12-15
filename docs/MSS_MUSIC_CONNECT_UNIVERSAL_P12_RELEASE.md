# MSS MUSIC CONNECT UNIVERSAL P12 — publication et blocages CI

Base : V7(23). Le workflow Windows [49546217802](https://github.com/perrinalexandre38530-star/Darts-Counter-V7/actions/runs/49546217802) a réussi la compilation, les tests et la création de l'installateur. Artifact `MSS-Desktop-Windows-pilot-x64` non expiré lors de la consultation ; étape publish-pilot ignorée. Cela ne démontre pas une détection GSMTC sur un PC réel.

- Le dépôt de distribution est préconfiguré dans wrangler.toml.
- La publication du pilote non signé est automatique sur le dépôt officiel public, depuis la branche par défaut ou un tag de version explicite, après compilation et vérification de l'installateur. `MSS_DESKTOP_PUBLISH_PILOT=false` désactive cette publication. L'intégration de P12 sur main constitue l'opt-in de publication ; si le propriétaire ne veut pas publier le pilote, régler cette variable avant intégration. Les forks, branches de travail et dépôts privés ne publient pas. Le pilote reste un prerelease, pas une version stable signée. Pas de remplacement silencieux d'une version existante.
- Après déploiement des Pages Functions et publication réussie, le bouton Windows existant trouve le fichier réel. Aucun EXE n'est ajouté au ZIP. Aucune publication ou modification distante réalisée par ce patch.
- CI Android : les journaux du workflow 49546217846 indiquent `Failed to find package 'tools'` durant setup-android. Demander explicitement `platform-tools` évite l'ancien paquet retiré, en conservant l'installation explicite d'API 36 et build-tools 35.0.0. Même correction pour le workflow AAB manuel. Aucun AAB n'est publié.
- Déclaration TypeScript du plugin Vite Bandcamp ajoutée pour l'erreur TS7016 constatée dans le Quality Gate 49546217847. Les autres erreurs strictes et le contrat cloud/social en échec ne sont pas corrigés par P12 ; ne pas considérer la CI globale comme verte.

## Web (configuration administrateur restante)

AudD n'est pas activé dans le wrangler.toml de référence. Les endpoints publics n'ont pas pu être consultés depuis l'environnement de travail. Ne pas activer sans clé, consentement aux conditions de traitement des extraits audio et budget fournisseur. Suivre P10 : secret Cloudflare MSS_AUDD_TOKEN, puis MSS_MUSIC_RECOGNITION_PUBLIC="true" sous [vars] et déploiement. Les modes auto et manuel, les limites et la confidentialité restent inchangés. Aucun coût engagé, aucune clé requise des utilisateurs.

## Tests réels attendus

Depuis https://multisports-scoring.pages.dev, vérifier la disponibilité Windows et, après publication, télécharger et installer le pilote. Tester la remontée des métadonnées dans la version native avec une musique dans Chrome. En web pur, après activation AudD, tester la reconnaissance manuelle et automatique avec autorisation d'un onglet audio. Ne pas confondre reconnaissance par échantillon et lecture des sessions système. YouTube reste actif ; Deezer reste grisé. Les sauvegardes, la synchronisation, les contrôles natifs et les dimensions de topnav sont inchangés.
