# MSS Music Connect Universal P5 — sélection stable Android / Windows

Base : Darts-Counter-V7(16).zip. Patch de sources uniquement, à intégrer à la racine du projet après P4.

## Comportement

- Priorité réelle : lecture > transition (buffering/changement) > pause. Le lecteur préféré ne peut pas faire passer une session en pause devant une session active.
- À priorité égale : choix explicite de l'utilisateur, puis dernière source sélectionnée, puis règle locale déterministe (Windows : session courante puis identifiant ; Android : identifiant). L'ancienne source n'est qu'un indice de sélection, pas un cache de titre ou de pochette.
- Si le lecteur disparaît, le dernier identifiant est effacé dès qu'un instantané valide ne contient plus de piste. Après une erreur transitoire, les métadonnées sont effacées et l'indice de sélection peut être conservé pour la reprise.
- À la désactivation, les métadonnées affichées sont effacées avant la réponse native. Les réponses de lecture et les confirmations d'action d'un ancien cycle ne peuvent pas rétablir cet affichage. Si l'opération native échoue, l'interface signale l'erreur et réinterroge l'état réel du service.
- Le centre de contrôle distingue une indisponibilité temporaire de l'absence de permission. Aucune extension ni nouvelle permission.
- Pas de changement des fournisseurs directs, de la topnav, des sauvegardes ou de Cloudflare. YouTube reste actif ; Deezer reste grisé en connexion directe.

## Installation et compatibilité

La partie web est à déployer comme d'habitude. Recompiler l'APK et le Desktop Windows (version 0.2.1) pour bénéficier du départage stable natif. Le champ `previousSourceId` est additionnel et facultatif côté nouvelle passerelle. La compatibilité avec un ancien binaire doit être vérifiée sur l'appareil ; un ancien binaire ne fournit pas le nouveau départage. Le navigateur/PWA seul ne peut toujours pas consulter les sessions externes. Le suivi est actif lorsque MSS est visible, interrogation toutes les deux secondes, sans transmission vers un serveur ni historique musical.

La préférence concerne une application/source, pas un onglet individuel lorsque le système fournit le même identifiant pour plusieurs sessions. Les sessions externes sans métadonnées peuvent afficher « Titre non fourni ». La disponibilité de la pochette et des autres informations dépend du lecteur source.

## Tests locaux

Exécutés avec Node 22.16, TypeScript global et JDK :
- `node tools/test-music-universal-p1.mjs` à `p5.mjs` (séparément) : OK.
- 144 scénarios bidirectionnels de priorité Java P5 et 49 scénarios P2 : OK.
- `node tools/test-youtube-handoff-p42.mjs` : OK.
- `node --experimental-strip-types tools/test-youtube-header-dock-p4.mjs` : 1476 combinaisons OK.
- `node tools/test-bandcamp-playback-p165.mjs`, `test-bandcamp-resilience-p166.mjs`, `test-bandcamp-queue-p167.mjs` : OK (simulations).
- `node tools/guard-mss-music-player.mjs` : OK.

Les tests JS simulent les ponts natifs, pas les lecteurs réels. Pas de compilation complète Vite, Android ou Rust/Windows dans cette livraison. Le workflow Windows P4 exécutera les tests Rust, dont les assertions de classement P5, à la compilation. Prochaine étape : P6, commandes natives de lecture/pause/précédent/suivant selon les capacités de la session.
