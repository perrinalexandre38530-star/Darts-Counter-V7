# MSS Bridge H9 — contrôle de compte et archives (ZIP105)

Installation : extraire les fichiers du patch à la racine du projet. Aucun changement Android natif, aucune migration nouvelle : la migration cloud H5B existante reste nécessaire. Le build web et son déploiement habituel suffisent pour le Web ; reconstruire le pilote H8 pour embarquer cette version sur Android.

## Fonctionnement
- Match Connect > Synchro > Contrôle des archives : nombre de parties uniques, copies dédupliquées dans les vues, rapports statistiques et impacts complets, nombre d'archives locales, identités non associées ou contradictoires. Le résultat couvre les partitions locales du compte connecté et non les autres comptes.
- Choisir explicitement le profil pour un nom contradictoire ou absent. Cette décision s'applique atomiquement aux partitions locales concernées du compte et à la partition active. Les stats sont ensuite recalculées depuis le modèle de lecture, sans créer de parties natives.
- Les associations cloud anciennes restent des observations immuables. H9 ne remplace ni ne supprime les anciennes observations cloud. Après synchronisation le choix local est envoyé comme observation ; sur un autre appareil, une ancienne ambiguïté doit être résolue explicitement à nouveau. Aucun choix cloud arbitraire ou fusion par pseudo.
- La modification normale d'une association ne remplace plus toutes les associations en cas de modification concurrente : les noms non édités sont préservés, et une modification concurrente du même nom est rejetée.
- La lecture locale des parties et des associations s'effectue dans une seule transaction. Les lots contenant plusieurs occurrences du même identifiant sont consolidés avant écriture.
- Les observations cloud invalides sont isolées, comptabilisées et signalées ; les rapports vérifiés restent récupérables. Aucune donnée invalide n'est importée ni supprimée. Les vérifications d'identité du compte, les limites de pagination et les empreintes restent obligatoires.
- Aucun changement des statistiques natives, History V4, sauvegardes MSS/NAS ni classements officiels. Les copies inter-partitions restent conservées physiquement, mais comptées une seule fois dans les vues existantes.

## Vérification
Node 24 : `node tools/test-match-connect-history-h9.mjs`. Deux appareils simulés, conflit de profils, profil absent, modification concurrente, déduplication, restauration malgré une observation invalide et panne réseau simulée. Les transactions IndexedDB et l'UI sont vérifiées statiquement, pas via un navigateur réel. Les tests H1, H2, H6.3, H6.4, H6.5/H7 et H8 ont aussi été exécutés. Build complet et synchronisation réelle Supabase sur deux appareils à valider.
