# MSS Universal Sync P6 — History / Stats / Records
Base exacte : Darts-Counter-V7(112).zip. Patch différentiel uniquement.

## Installation
1. Sauvegarder séparément les données locales de chaque appareil.
2. Dans le SQL Editor Supabase du projet existant, exécuter entièrement `supabase/migrations/20261209203000_history_sync_p6.sql` (après les migrations précédentes). Vérifier que la transaction se termine sans erreur.
3. Copier les fichiers du patch à la racine du dépôt puis redéployer. Actualiser tous les appareils afin de ne pas conserver d'anciens clients, dont le mode force-replace pouvait supprimer les parties distantes absentes localement.
4. Sur deux appareils du même compte, créer deux parties terminées de sports différents, vérifier leur union, modifier une partie et vérifier son actualisation. Tester hors ligne une suppression explicite puis reconnecter. Contrôler les statistiques dérivées et le changement de compte. Ne pas supprimer les données locales pendant les essais.

## Comportement
- Réutilise `account_sync_documents` / `history_match`, une ligne par partie, RLS existante. Pas de nouvelle table, de NAS ou de stockage R2 nécessaire pour ce chemin History. Les autres fonctions de sauvegarde existantes ne sont pas supprimées.
- Inventaire de métadonnées paginé par identifiant stable; aucune écriture de rattrapage si l'inventaire échoue; lecture détaillée uniquement pour un match absent ou plus récent. La reprise en ligne et les événements Realtime existants sont complétés par un rattrapage visible toutes les deux minutes environ (selon les événements de l'orchestrateur). Les parties en cours ne sont pas visées.
- Comparaison des horodatages par match; garde SQL sur insert/update y compris anciens clients : une révision égale ou inférieure ne remplace pas une ligne active. Suppression explicite prioritaire, tombstones persistants, sans résurrection automatique. Les divergences à horodatage égal ne sont pas résolues champ par champ. Les horloges restent une limite de l'approche actuelle.
- Les écritures refusées restent locales; seuls les identifiants retournés par le serveur sont acquittés. Les tombstones V4 de suppression explicite sont relus lors des reprises. Un force-sync ne supprime plus les parties distantes absentes de l'appareil et n'attribue plus un nouvel horodatage arbitraire à un ancien backup. Un marqueur `restore_replace` peut être levé uniquement lorsqu'une partie distante active est récupérée; une vraie suppression n'est pas levée par ce chemin.
- Le cache de lecture History.get inclut le namespace du compte. Les statistiques et records dérivés restent construits à partir de History V4; aucun nouveau miroir d'agrégats. Les données supplémentaires de training, réglages et records autonomes seront traitées dans les phases suivantes.
- Suppression du doublon payloadCompressed dans les nouveaux envois lorsque le payload décodé est disponible; pas de purge rétroactive. Les images inline sont exclues par le sérialiseur existant.

## Quotas
512 Kio maximum par payload JSON côté serveur, budget logique 8 Mio par compte et 64 Mio global pour history_match, estimés sur le JSON textuel et 256 octets par ligne + identifiant. Le trigger utilise un verrou transactionnel et des agrégats de taille; les performances en charge restent à mesurer. Les données déjà présentes ne sont pas effacées pour respecter ces limites. Si le plafond est atteint, des parties peuvent rester uniquement locales; une temporisation de cinq minutes évite les rafales d'écriture. Ces plafonds ne couvrent pas les index, WAL, réseau, autres tables ou la facturation globale Supabase. L'offre gratuite ne permet pas une synchronisation illimitée. Aucune modification du plan de facturation. Une suppression peut également rester en attente si son marqueur ne tient pas dans le budget. La restauration volontaire d'un match déjà supprimé sur le cloud n'est pas prise en charge par ce moteur automatique.

## Tests et limites
- `node --experimental-strip-types tests/competition-sync-p1.mjs`, `node tests/competition-sync-p2.mjs`, `node tests/account-sync-p3.cjs`, `node tests/private-media-sync-p4.cjs`, `node tests/team-organization-sync-p5.cjs` : PASS (TypeScript installé pour les tests CJS).
- `node tests/history-sync-p6.cjs` : PASS, exercice du code bootstrap/écriture avec simulateur PostgREST; union, révisions, suppression, restauration, quota, inventaire incomplet, pagination, isolation, taille, transpilation.
- `tsc --strict --target es2022 --module commonjs --noEmit src/lib/historySyncPolicy.ts` : PASS.
- Contrat Stats/History/Backup W9 : PASS sous Node 22 avec strip-types.
- Ancien contrat V118 : 12/16 identique avant et après P6. Contrat scope V140 : échec sur l'assertion statique useAuthOnline, fichier non modifié. Contrat V119 non exécuté jusqu'au bout dans l'environnement extrait (fichier functions/api/storage/backups non extrait).
- Pas de PostgreSQL/Supabase réel ni de dépendances complètes pour le build Vite dans cet environnement. SQL vérifié statiquement, pas exécuté. Pas de test navigateur/appareils réels. La synchronisation intégrale de toutes les données du compte n'est pas encore terminée.
