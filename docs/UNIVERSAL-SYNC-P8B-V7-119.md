# MSS Universal Sync P8 BIS — V7(119)

## Installation

1. Conserver une sauvegarde locale de chaque appareil. Installer les migrations précédentes P1, P2, P4, P6, P7 et P8 si elles ne sont pas déjà appliquées. La V7(119) contient le code P8, mais le ZIP ne permet pas de confirmer sa migration distante.
2. Exécuter `supabase/migrations/20261209220000_history_resume_sync_p8b.sql` dans le SQL Editor du projet Supabase existant. Ne pas modifier le plan ou les paramètres de facturation.
3. Superposer les fichiers du patch à la V7(119), redéployer et actualiser les appareils. Aucun nouveau fournisseur, NAS ou R2.

## Périmètre

X01 V3 (journal de lancers complet, incluant le checkpoint critique), Killer classique/progressif et Gros 6, si le checkpoint contient une configuration et un état valides. P8 (5 vies, Chase, Halve-it, Split Score) est conservé. Une partie se synchronise par identifiant, dans le type privé `history_resume_p8b` de la table existante `account_sync_documents`. Les parties terminées et suppressions explicites restent dans `history_match` (P6), qui ferme le checkpoint de même ID. La lecture distante n'est appliquée que sur Home/Jeux/Sélecteur de sport/Stats/StatsHub. Le transfert est regroupé (5 secondes), avec reprise via la synchronisation du compte existante. Les volumes sont des instantanés complets, pas des deltas de volées. Pas de nouvel abonnement. Plafonds serveur: 640 Kio/document (incluant marge de métadonnées), 2,5 Mio/compte, 32 Mio global pour P8 BIS, distincts des plafonds P8; ils ne couvrent pas les autres services ni le trafic Supabase.

Deux modifications divergentes sont conservées tant que l'utilisateur n'a pas choisi la version dans la carte Historique; la décision est liée aux deux instantanés et à la révision lue. Une absence distante après acquittement est ambiguë et ne déclenche pas d'écriture. Les écritures Supabase font un CAS sur la révision et `updated_at`. Les reprises appliquées sont réécrites atomiquement dans V4 et le miroir local, sous contrôle de l'état courant et du compte. Les images inline sont exclues de ce transport et les champs d'authentification usuels filtrés.

## Vérification manuelle indispensable

- Sur deux appareils connectés au même compte: créer une partie X01, jouer plusieurs volées, retourner à Jeux, attendre la synchronisation, vérifier Historique > En cours sur l'autre appareil, reprendre et comparer scores/config/journal (tester aussi ANNULER).
- Répéter Killer, Killer progressif, Gros 6; créer deux parties distinctes puis vérifier leur récupération. Modifier la même partie sur deux appareils hors ligne, reconnecter et vérifier la résolution du conflit dans Historique. Ne pas utiliser de données réelles pour le test de conflit.
- Terminer une partie, puis vérifier qu'elle est classée dans les parties terminées et n'est pas réactivée. Tester une suppression volontaire hors ligne puis reconnexion; vérifier P6 et les quotas.
- Changer de compte et vérifier l'isolation; couper le réseau et confirmer la persistance locale. Observer les requêtes et quotas Supabase, surtout si le projet est déjà limité.

## Tests et limites

Tests de simulation du moteur P8 BIS et régressions P1–P8 réussis dans l'environnement de préparation. Vérification TypeScript stricte isolée du nouveau moteur et transpilation des fichiers modifiés. Le build Vite complet, les transactions IndexedDB réelles, les tests de charge, les triggers PostgreSQL sur Supabase et les essais multi-appareils réels ne sont pas validés ici. La réception peut être différée tant que l'écran de jeu est ouvert, que le réseau est indisponible, ou si les quotas sont atteints. Les conflits n'offrent pas de fusion dart par dart. La synchronisation des checkpoints anciens sans état valide et des parties dont les identifiants de fin diffèrent reste à valider. Les horloges fortement désalignées demandent encore des tests. CRICKET n'est pas intégré: son autosave ne contient pas un état complet explicite du tour actif, et le chemin de reprise doit être audité. Les autres modes et les presets/configurations autonomes restent à intégrer. Le mode spectateur public est inchangé.

Commandes de tests (avec dépendances du projet installées):

```
node --experimental-strip-types tests/competition-sync-p1.mjs
node tests/competition-sync-p2.mjs
node tests/account-sync-p3.cjs
node tests/private-media-sync-p4.cjs
node tests/team-organization-sync-p5.cjs
node tests/history-sync-p6.cjs
node tests/training-sync-p7.cjs
node tests/darts-draft-sync-p8.cjs
node tests/history-live-sync-p8b.cjs
```
