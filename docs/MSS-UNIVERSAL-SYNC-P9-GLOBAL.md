# MSS UNIVERSAL SYNC — P9 GLOBAL / V7(122)

## Installation

1. Exporter une sauvegarde locale de chaque appareil avant mise à jour.
2. Vérifier les migrations P1, P2, P4, P6, P7, P8 et P8 BIS existantes, puis exécuter `supabase/migrations/20261209223000_game_sync_global_p9.sql` dans le SQL Editor Supabase. Ne pas supprimer les migrations antérieures.
3. Copier les seuls fichiers du ZIP dans le projet V7(122), lancer `npm run build`, redéployer puis actualiser tous les appareils. Ne pas mélanger clients anciens et nouveaux durant le test.
4. Se connecter au même compte. Sur l'appareil A, modifier une configuration ou créer un checkpoint, quitter l'écran de jeu, puis vérifier sa réception sur B depuis un écran sûr (Accueil, Jeux, Stats, Paramètres ou menu sportif pris en charge). En cas de conflit, ouvrir les outils du compte. Pour Spider, reprendre avec la même signature de configuration.
5. Tester en inversant A et B, puis hors connexion/reconnexion. Ne pas supprimer les anciennes sauvegardes avant validation réelle.

## Périmètre logiciel

- History V4 : extension du moteur P8 BIS au catalogue Wave61 (74 identifiants) lorsque le checkpoint contient la configuration, les joueurs, l'index actif et le journal ; nouveaux formats ciblés Castle, Gotcha, Hare & Hounds, Pendu, Menteur, Crados, 51 by 5, Looper, Call Three, Steeplechase, P'tit Hun, BSS King, Darts Poker, Football DARTS, Ocean Control, Cargo, Darts Firefighter, Loterie, Super Bull, Challenge standard et Top 10/Morpion (validateurs spécifiques). Le filtre écarte les checkpoints non compatibles et terminés. La compatibilité de chaque écran réel n'a pas été vérifiée.
- Moteur générique `game_slot_p9` : Baby-foot, Pétanque, Ping-pong, Dice (store commun), Bob's 27, Spider (par signature), Tossit, configurations déjà persistées, presets Football DARTS et X01 rapide. Un slot est un instantané, pas un journal de parties : on fusionne les slots distincts, pas les volées de deux parties concurrentes. Si les deux versions divergent sans base commune, choix explicite dans les outils du compte. Pas d'application distante pendant une partie ou un configurateur ouvert.
- Stockage local séparé par compte, reprise des anciennes clés via la politique de revendication existante (le premier compte à revendiquer une ancienne clé non scopée en devient propriétaire). Les anciennes clés restent en place ; une suppression explicite est représentée par un marqueur. L'export portable inclut les slots du compte actif et la restauration n'écrase pas les versions locales plus récentes. Pas de transfert entre comptes.
- Les médias encodés inline sont écartés des documents distants ; P4 reste responsable des images. L'historique final reste dans P6. Aucun NAS, aucun nouveau fournisseur, aucun changement de facturation.

## Limites / quotas

Les reprises des modes sans checkpoint complet (notamment CRICKET, SHANGHAI, BASEBALL, CAPITAL, Foot terrain et Mölkky selon leur moteur), les états React temporaires, MSS KIDS et les challenges arcade non compatibles nécessitent encore un raccordement explicite. Tous les presets non persistés ne sont pas inclus. Les tests Wave61 sont des exemples synthétiques de format, pas 74 essais de jeu. Le retour dans le même écran sur un autre appareil, la persistance réelle IndexedDB, le build complet et la migration Supabase doivent être validés en conditions réelles. Des conflits sur un même slot doivent être résolus par l'utilisateur, pas par l'horloge seule.

La table privée existante `account_sync_documents` est réutilisée. Plafonds P9 supplémentaires : 640 Kio/document, 4 Mio/compte, 32 Mio globaux de slots ; le budget History live P8 BIS reste 2,5 Mio/compte et 32 Mio globaux. Limites logiques, pas plafonds de facturation ni garantie de service gratuit illimité. En cas d'échec distant, les données restent locales, et une temporisation évite les écritures répétées. Les instantanés ne sont pas des deltas par fléchette. Garder l'offre gratuite et contrôler les quotas déjà signalés par Supabase.

## Tests locaux

`node --experimental-strip-types tests/competition-sync-p1.mjs` (Node 22), `node tests/competition-sync-p2.mjs`, tests P3 à P8 BIS et `node tests/game-sync-global-p9.cjs` (TypeScript installé). Tests de simulation, sans connexion au serveur de production.
