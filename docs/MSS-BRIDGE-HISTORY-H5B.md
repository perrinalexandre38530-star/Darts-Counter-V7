# MSS Bridge History H5B — ZIP 97
## Installation
1. Exporter une copie JSON de l’archive externe depuis Match Connect > Fichiers.
2. Appliquer la migration `supabase/migrations/20261221100000_bridge_history_cloud_h5b.sql` dans le projet Supabase MSS (SQL Editor ou pipeline de migrations habituel). Elle ne touche aucune table History V4.
3. Intégrer le ZIP différentiel, compiler `npm run build`. Pour le pilote Android, lancer le script existant `tools/install-history-pilot-h3.ps1` depuis la racine.
4. Dans Match Connect > Historique > Cloud, connecté au même compte MSS, cliquer Synchroniser mes parties. Sur l’autre appareil faire de même. Les vues Historique externe et Stats externes lisent toutes les partitions du compte. L’archive de travail peut être sélectionnée dans Match Connect.
5. Les associations cloud uniques et compatibles avec les IDs locaux sont proposées; les valider explicitement. Les liens divergents ne sont pas écrasés. Les profils natifs doivent être restaurés séparément par le mécanisme existant.
6. Option auto-sync : facultative, sur cet appareil, pendant que Match Connect est ouvert, au premier plan, toutes les 5 minutes et au retour au premier plan (délai minimum 1 min). Pas de service de fond ni scan externe automatique.

## Contrats / limites
- RLS par `auth.uid()`, insert/select uniquement; observations immuables, empreinte SHA-256, pagination par séquence, réessais idempotents. Fusion des champs absents sans remplacer une statistique existante. Les divergences sont conservées dans le cloud et signalées; elles ne sont pas arbitrées automatiquement.
- Les suppressions locales et les désassociations ne sont pas propagées. Une partie retirée localement peut réapparaître. Les anciens liens sont des propositions et peuvent nécessiter arbitrage manuel. Pas de suppression cloud individuelle dans H5B.
- 30 000 observations (résumés, enrichissements, liens) maximum côté client; transfert par paquets de 100. Une nouvelle synchronisation reprend sans dupliquer les observations déjà envoyées. Aucun effet sur les backups natifs, le verrou incident ou les manifestes Android. Le format source reste limité aux duels X01 supportés par H1/H2.
- Les rapports sont envoyés au cloud uniquement via action de synchronisation ou option auto-sync explicite. Le stockage est privé au compte via RLS, pas chiffré de bout en bout.
- Validation locale : `node tools/test-match-connect-history-h5b.mjs [chemin-vers-bundle-réel.json]` (backend simulé, sans réseau). Le SQL et le build complet doivent être testés sur le vrai projet avant publication.
