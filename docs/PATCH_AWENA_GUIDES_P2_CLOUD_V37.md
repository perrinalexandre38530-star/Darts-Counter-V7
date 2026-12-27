# AWENA ACADEMY — P2 Cloud centralisé (V37)

## Contenu du patch
- Réutilisation du Worker Cloudflare `mss-content-packs` et du bucket privé R2 `dart-scans`.
- Nouveau préfixe isolé `mss-awena-guides/v1/` (différent de `mss-content-packs/v1/`). Le Worker ne sert que les identifiants, versions et pages répertoriés dans le catalogue publié.
- Catalogue dynamique `catalog.json`, récupération à l'ouverture et à la reconnexion, bouton actualiser. Aucun ZIP intégré au bundle, lecture page WebP par page, PDF individuel, installation hors connexion ZIP à la demande (SHA-256 et validation format).
- Conservation des importations P1 personnelles dans un espace distinct. Les nouvelles copies hors connexion sont versionnées et ne modifient pas les anciennes copies privées; remplacement transactionnel après téléchargement intégral.
- Les 331 liens MSS / 150 numéros / 315 pages de P1 restent en place. Les modules X01, autres sports, audio, publicités et statistiques ne sont pas modifiés.
- La fiche graphique pilote est fournie séparément: exercice 1 « Position des pieds », Awena officielle de V37. Elle n'est pas injectée dans le pack public. Le texte et les encadrés sont conservés visuellement; la position du pied doit encore être corrigée au contact de l'oche dans la prochaine version graphique (le dessin d'origine contient déjà cet écart).

## Mise en place (administrateur MSS, une seule fois)
1. Décompresser le ZIP de patch à la racine du projet V37, écraser les chemins indiqués.
2. Avec les dépendances npm et l'accès Cloudflare existant, déployer le Worker :
   ```sh
   npm run deploy:content-packs-worker
   ```
3. Décompresser le pack privé P1 dans un dossier **hors Git et hors public/** (la machine administrateur uniquement). On doit trouver les dix fichiers MSS_GUIDE_*.zip.
4. Valider le lot localement (Python 3.11+):
   ```sh
   python tools/publish-awena-guides.py --source "CHEMIN_DU_DOSSIER_DES_10_ZIP"
   ```
5. **Uniquement après obtention/confirmation du droit de mise à disposition publique pour les fichiers concernés**, publier :
   ```sh
   python tools/publish-awena-guides.py --source "CHEMIN_DU_DOSSIER_DES_10_ZIP" --publish --rights-confirmed
   ```
   Les 335 objets sont contrôlés, envoyés à R2 puis le catalogue est publié en dernier. Les versions sont dérivées du SHA-256 du ZIP. Le script teste ensuite le catalogue et les URL publiques de début/fin de chaque guide. Ne pas créer de bucket public ni publier les fichiers dans Git/Cloudflare Pages. En cas d'échec avant la publication du catalogue, les nouveaux objets ne sont pas servis par le Worker.
6. Construire/déployer normalement le projet MSS (Pages et Android). Le catalogue se met à jour sans rebuild. Pour une passerelle personnalisée, utiliser VITE_AWENA_GUIDE_BASE_URL avec l'URL du préfixe ci-dessus.

## Utilisation
TRAINING > AWENA ACADEMY > GUIDES PDF. Les dix titres sont visibles; « En ligne » signifie que le catalogue Cloudflare les annonce, « À paraître » qu'ils ne sont pas publiés. Sélectionner, lire, télécharger le PDF ou « Garder hors ligne ». L'import manuel P1 reste une option, jamais obligatoire pour les guides publiés. Si le réseau est indisponible, la dernière liste est mémorisée et une copie déjà téléchargée reste lisible. Les médias stockés sur R2 ne sont jamais incorporés dans l'APK.

## Vérification
```sh
node tools/test-awena-remote-guides.mjs
node --experimental-strip-types tools/test-awena-private-guides.mjs
```
Tests locaux PASS : validation des 10 archives (315 pages, 335 objets), accès à une version publiée uniquement, refus d'un brouillon et d'un ancien numéro de version, MIME PDF, HEAD, anciennes routes content-packs intactes. L'outil de publication refuse --publish sans confirmation des droits. Déploiement Cloudflare, build et tests PWA/Android/TV non exécutés ici; nécessitent le compte et les dépendances du projet. Les archives originales ne sont pas diffusées par ce patch.
