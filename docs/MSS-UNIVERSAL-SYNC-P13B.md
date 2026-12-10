# P13B — Republication volontaire depuis une copie locale
Base : Darts-Counter-V7(12)(1).zip. Ce patch ne contient que les fichiers modifiés/créés.

## Installation
1. Conserver une sauvegarde saine indépendante de chaque appareil.
2. Dans Supabase SQL Editor, vérifier que les migrations P6 et Emergency Guard sont déjà appliquées, puis exécuter `supabase/migrations/20261210163000_history_recovery_p13b.sql`. Cette migration remplace la fonction du trigger P6 et ajoute une RPC authentifiée ; elle ne modifie aucune ligne pendant l'installation. Le trigger d'urgence reste en place. Ne pas exécuter de nouveau l'ancienne migration P6 après P13B.
3. Décompresser le ZIP à la racine du projet. Exécuter `node tests/history-recovery-p13b.cjs`, `node tests/history-parity-p13.cjs`, `node tests/history-sync-p6.cjs`, `node tests/universal-sync-p11.cjs`, puis `npm run build`.
4. Déployer après validation. Dans Réglages, centre MSS UNIVERSAL SYNC, lancer la recherche de quarantaines depuis l'appareil ayant la sauvegarde la plus complète. Sélectionner une partie dont la conservation est certaine et confirmer sa republication. Vérifier ensuite la parité et l'historique sur l'autre appareil, avant de poursuivre.

## Contrat
- Aucun changement de la synchronisation automatique des suppressions ; aucun effacement local/distant par le nouveau chemin.
- Inventaire de quarantaines borné à 1000, exact ou refusé. Un candidat est un en-tête terminé local sans marque locale de suppression ; le contenu canonique décodé non vide est revalidé avant l'envoi. Pas de récupération automatique ou en masse.
- La RPC opère uniquement sur le compte authentifié (RLS existante), avec CAS sur l'identifiant, la révision et la date de suppression. Une marque distante qui contient encore un payload non vide reste intacte. La révision réelle de la partie locale est conservée ; pas d'horodatage artificiel.
- Les budgets P6 restent inchangés (512 Kio par payload, 8 Mio par compte, 64 Mio global logique). Le serveur vérifie ses propres limites. Si la RPC ne confirme pas une mise à jour, relancer le diagnostic avant toute nouvelle tentative.
- Les autres appareils récupèrent les lignes réactivées par la synchronisation normale. Une marque locale explicite ou historique reste bloquante ; P13B ne la lève pas. Une partie sans copie locale saine ne peut pas être reconstruite. Les anciennes suppressions intentionnelles ne doivent pas être republiées.
- Les données du diagnostic copiable P13A ne contiennent toujours pas d'identifiants de parties ; les identifiants sont affichés localement dans le nouveau panneau uniquement.

## Validation
Tests de simulation et transpilation TS/TSX exécutés. SQL vérifié statiquement ; pas de serveur PostgreSQL ni de dépendances complètes du projet dans cet environnement. Build et test SQL/intégration sur compte de test, puis test réel multi-appareils indispensables avant utilisation en production.
