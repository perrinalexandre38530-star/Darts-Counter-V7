# MSS Universal Sync P4 — V7(109)

## Installation

1. Conserver les migrations P1/P2 et sauvegarder les deux appareils séparément avant toute migration.
2. Exécuter `supabase/migrations/20261209193000_private_media_sync_p4.sql` dans le SQL Editor Supabase du projet existant (une fois, transactionnelle).
3. Copier les fichiers du patch à la racine du projet en conservant les chemins, puis construire et redéployer.
4. Sur les deux appareils, se connecter au même compte et vérifier dans le diagnostic de synchronisation la couverture « Médias privés P4 ». Créer ou modifier un avatar, une photo de dartset et un logo d'équipe privée ; vérifier les changements et le cas d'une image absente. Ne pas supprimer les anciennes sauvegardes avant validation réelle.

## Architecture et limites

- V2 IndexedDB reste le coffre local. Seules les références privées du compte courant sont rapprochées : profil, bot personnel, dartset, équipe, club et galerie. Les sources publiques des organisations gardent leur fonctionnement actuel. Les images du catalogue ne sont pas envoyées par le nouveau moteur si leur chemin source est reconnu comme intégré à l'application.
- Le manifeste distant ne contient que les clés, SHA-256 et dates de révision. Les pixels sont récupérés ou envoyés lorsque nécessaire. SHA-256 vérifié à l'envoi et à la réception. Une image identique du même compte est stockée une fois dans les nouvelles tables.
- Realtime sur les références uniquement ; relance après modification locale, focus, reconnexion et contrôle de secours à la minute. Révisions d'images explicites, comparaison par timestamp, égalité conflictuelle arbitrée côté distant, contrôle optimiste avant écriture. Les horloges incorrectes restent une limite ; un timestamp supérieur à cinq minutes dans le futur est refusé.
- Les écritures automatiques R2 sont désactivées dans les chemins privés traités par P4. Les anciens objets R2 restent lisibles en secours ; les sauvegardes R2 explicitement choisies et les autres fonctionnalités R2 du projet restent distinctes. Les anciens caches V1 sans propriétaire ne sont pas automatiquement publiés par P4 ; utiliser une restauration manuelle contrôlée pour les récupérer si nécessaire.
- Plafonds : 800 000 octets par data URL (base64 comprise), 8 Mio par compte, 32 Mio cumulés de payload, 400 références par compte et 4 000 au total. Ces quotas ne couvrent pas les index, TOAST, WAL, trafic ni le reste du projet Supabase. Aucun changement de facturation. Si un quota/service bloque, les médias restent dans le coffre local, avec réessai temporisé. Les nouvelles tables sont privées, RLS sur les références, accès pixels via RPC propriétaire uniquement.
- Les logos/couvertures de tournois continuent de transiter dans les documents P1/P2 ; séparation dédiée à faire en préservant la page publique. Les suppressions explicites de références média indépendamment des entités et le nettoyage des références orphelines restent à traiter ; les blobs non référencés après remplacement sont supprimés côté serveur. Les suppressions d'entités restent gérées par leurs moteurs existants.
- P4 ne constitue pas un remplacement de tous les usages historiques de R2/NAS dans l'application. Ni suppression de sauvegarde existante, ni activation d'un abonnement, ni création de bucket public.

## Vérification réalisée localement

- `node --experimental-strip-types tests/competition-sync-p1.mjs` : PASS
- `node tests/competition-sync-p2.mjs` : PASS
- `NODE_PATH="$(npm root -g)" node tests/account-sync-p3.cjs` : PASS
- `NODE_PATH="$(npm root -g)" node tests/private-media-sync-p4.cjs` : PASS (Supabase et IndexedDB simulés)
- Transpilation TypeScript/TSX des fichiers modifiés et compilation stricte isolée du moteur P4 avec interfaces simulées : PASS.
- Build complet, migration PostgreSQL réelle, test RLS réel et synchronisation PC/mobile : non exécutés dans cet environnement.
