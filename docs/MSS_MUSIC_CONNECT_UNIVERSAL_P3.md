# MSS Music Connect Universal P3 — MSS Desktop Windows (pilote)
Base : Darts-Counter-V7(14).zip, Universal P2 inclus. Extraire les fichiers du patch à la racine du dépôt. Le projet Windows se trouve dans `desktop/windows` ; les dépendances npm et les scripts racine, la configuration Cloudflare et Android sont inchangés.

## Architecture et limites
- Tauri 2 / Microsoft WebView2, fenêtre native Windows 10/11 x64 (Windows 10 1809 minimum pour la future API GSMTC). L'application Desktop charge uniquement comme page d'accueil la version officielle HTTPS `https://multisports-scoring.pages.dev/`. Les mises à jour du site restent indépendantes du shell. Aucun serveur local, extension ou mode développeur pour les utilisateurs finaux.
- Choix délibéré du site hébergé plutôt qu'un dist local : les routes `/api`, fonctions Cloudflare et callbacks web restent sur leur origine existante. Internet requis au démarrage ; aucune garantie de mode hors ligne. WebView2 possède son propre stockage local : les données du navigateur ne sont pas automatiquement transférées. Connexion au compte, synchronisation, sauvegardes et OAuth (en particulier Google, qui peut refuser un navigateur embarqué) devront être testés avant publication ; ne pas remplacer l'application web de production par le pilote.
- P3 ajoute un seul appel IPC non sensible `desktop_info`, restreint à la fenêtre principale et à l'origine HTTPS exacte. Aucune permission générique `core:default`, shell, fichiers, commandes OS, ni lecture de musique. Les autres origines n'ont pas cette capacité. Le code web vérifie la réponse et ne se fie pas à un user-agent. Un site officiel compromis pourrait appeler cette commande non sensible ; l'accès aux métadonnées en P4 nécessitera une politique d'autorisation dédiée et une activation explicite de l'utilisateur.
- Le centre de contrôle reconnaît la version Desktop après déploiement du nouveau code web, mais laisse la fonction musicale Windows désactivée. Android P2 inchangé. YouTube actif, Deezer grisé comme connexion directe ; Plexamp et Bandcamp inchangés. P4 : lecture GSMTC des métadonnées (titre, artiste, album, pochette, état), sélection et protection contre la détection du lecteur MSS lui-même. Pas encore réalisé.

## Construire le pilote sur GitHub (recommandé)
1. Intégrer le ZIP puis pousser sur une branche de test `mss-desktop-p3` : le workflow se déclenche sur les modifications de ce dossier pour les branches `mss-desktop-*`. Le workflow n’agit pas sur les autres branches.
2. GitHub Actions → **MSS Desktop Windows (pilot)** → Run workflow (sélectionner la branche contenant le patch). Pour un nouveau workflow, GitHub peut exiger qu'il soit présent sur la branche par défaut avant de proposer le lancement manuel ; ne pas déployer le pilote en production pour cela.
3. Télécharger l'artefact **MSS-Desktop-Windows-pilot-x64** du job réussi. Il contiendra le setup NSIS et le Cargo.lock utilisé. Conserver ce lock pour les builds suivants. Vérifier le fichier .exe avant installation. Aucun upload automatique vers une release publique. L'installateur pilote n'est pas signé : Windows SmartScreen peut avertir ; ne pas contourner les protections en cas de doute. Signature et distribution publique restent à traiter.

## Construire localement (développeur, pas utilisateur final)
Prérequis Windows : Microsoft C++ Build Tools (Desktop development with C++), Rust stable MSVC, WebView2. Voir https://v2.tauri.app/start/prerequisites/ et https://v2.tauri.app/distribute/windows-installer/.
```powershell
cd desktop/windows
cargo install tauri-cli --version "^2.0.0" --locked
cargo tauri build --bundles nsis --target x86_64-pc-windows-msvc
```
Setup attendu : `desktop/windows/src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/`.
Ce patch contient les sources, pas un .exe compilé. Cargo.lock sera généré au premier build ; versions majeures 2 utilisées, compilation à valider avant de figer les dépendances. Aucun certificat ni secret inclus. La première compilation doit confirmer aussi la configuration de l'installateur.

## Test d'acceptation Windows
- Installer uniquement le pilote issu de son propre dépôt ; ouvrir MSS ; vérifier portrait/paysage, accès aux API, compte, données et absence de nouveau crash.
- Déployer la partie React de P3 sur l'origine officielle avant de vérifier l'indication Desktop dans le centre de contrôle. Depuis le navigateur normal, Music Connect Windows demeure indisponible ; depuis la fenêtre native, le centre signale Desktop détecté mais lecture non implémentée.
- Vérifier Android et YouTube inchangés. Pas de modification de données pour le test de la passerelle.
- `node tools/test-music-universal-p3.mjs` vérifie la configuration, les limites IPC et le handshake TypeScript simulé. Le build Rust/NSIS Windows, le build complet Vite et les tests réels ne sont pas exécutés dans l'environnement de création de ce patch.
