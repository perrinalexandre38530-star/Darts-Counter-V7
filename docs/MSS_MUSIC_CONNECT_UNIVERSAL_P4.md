# MSS Music Connect Universal P4 — Windows GSMTC

Base : Darts-Counter-V7(15). Desktop pilote 0.2.0. Ce patch ne contient pas d'EXE.

## Fonctionnement
- Adaptateur Rust de lecture seule de `Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager` (Windows 10 version 1809 ou ultérieure, Windows 11 ; validation runtime à faire).
- Le centre de contrôle utilise le même contrat de métadonnées Android/Windows. Active le module Universal / Windows, lance un morceau dans un lecteur distinct, reviens dans MSS Desktop. Priorité au lecteur en lecture, puis préférence, puis session courante Windows.
- Titre, artiste, album, état, durée, position et miniature JPEG (128 px, si fournie/décodable). Actualisation toutes les deux secondes pendant la visibilité de MSS ; les métadonnées sont effacées à la désactivation ou si le service renvoie une erreur. La lecture audio reste assurée par le lecteur d'origine.
- Aucun compte Deezer/Spotify/etc. ni extension. Aucune capture audio ni API de streaming. Le nom de la source peut être le navigateur plutôt que le service ; les sessions d'un même navigateur peuvent partager le même identifiant.
- Pas de contrôle de lecture externe à ce stade. Une application qui ne publie pas ses données à GSMTC n'est pas détectable par ce module. Le filtre des identifiants MSS/WebView2 est conservateur ; à valider sur Windows réel pour éviter l'auto-détection et les doubles lectures.

## Sécurité
Consentement natif désactivé au démarrage et non persisté ; deux commandes IPC supplémentaires (activation et lecture). ACL et vérification de l'origine HTTPS exacte du site officiel et de la fenêtre principale. Pas d'accès aux fichiers, au shell, aux notifications ou aux jetons musicaux. Les données sont utilisées dans le webview MSS sans ajout d'envoi réseau ou d'historique. Comme en P3, la confiance dans le code servi par l'origine officielle est essentielle ; contrôler les scripts et la sécurité de cette origine avant distribution publique. Requêtes sérialisées, générations d'activation et normalisation stricte ; une opération Windows bloquée n'est pas annulée par le timeout JS et peut nécessiter un redémarrage du pilote. Le filtre local d'identifiants n'est pas une garantie d'identification de tous les lecteurs.

## Installation pilote
1. Intégrer le ZIP à la racine (fichiers modifiés uniquement). Lancer `npm run build` et déployer la version web officielle, car MSS Desktop charge le site Cloudflare existant.
2. Dans GitHub Actions, lancer `MSS Desktop Windows (pilot)` sur la branche contenant le patch. Le job Windows exécute `cargo test` puis `cargo tauri build` et publie le ZIP d'artifact contenant le setup NSIS si la compilation réussit. Sinon consulter le journal avant tout test. Alternativement sur une machine Windows de développement équipée des prérequis Tauri (Rust MSVC, outils C++ et WebView2), `cd desktop/windows` puis `npm run desktop:build` (Tauri CLI v2 installé).
3. Installer le setup généré, démarrer MSS Desktop (pas Chrome/PWA), ouvrir les trois points du centre de contrôle et activer MUSIC CONNECT UNIVERSAL / WINDOWS.
4. Jouer un titre dans Deezer/Spotify/YouTube dans un autre lecteur ou navigateur et vérifier titre, artiste, pochette, changement de titre, arrêt, choix du lecteur. Tester lecture interne MSS/YouTube/Plex/Bandcamp pour éviter l'auto-détection. Vérifier également l'authentification et le stockage propre au webview.
5. Désactiver le module et confirmer que les données disparaissent. Fermer puis relancer Desktop : consentement par défaut désactivé.

## Tests
Exécutés dans Linux : `node tools/test-music-universal-p1.mjs`, P2, P3 et P4 ; `node tools/test-topnav-p41-render.mjs`, `node tools/test-bandcamp-playback-p165.mjs`, `node tools/test-bandcamp-resilience-p166.mjs`, `node tools/test-bandcamp-queue-p167.mjs`, `node tools/guard-mss-music-player.mjs`. Tests JS/TS simulés et contrôles statiques, priorité Java P2 testée réellement avec JDK. Rust, installateur Windows, flux musical réel et build Vite complet non exécutés dans cet environnement. YouTube reste actif ; Deezer direct grisé. Aucun changement de sauvegardes, dépendances npm principales ou Cloudflare.
