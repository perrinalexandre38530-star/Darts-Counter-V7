# MSS Universal Sync P7 — V7(114)

## Installation
1. Sauvegarder les données locales de chaque appareil.
2. Exécuter `supabase/migrations/20261209210000_training_sync_p7.sql` dans le SQL Editor Supabase existant. Ne pas supprimer les migrations P1/P2/P4/P6.
3. Copier les fichiers du patch dans le projet à la racine, redéployer, actualiser tous les appareils. Ne pas conserver d'ancien client pouvant encore écraser `stats_sources`.
4. Tester avec le même compte : deux séances différentes sur PC/mobile, même leçon sur les deux (puis deux leçons distinctes), mode avion puis reconnexion, programmes et X01/Clock. Vérifier les résultats dans les deux sens et le statut `p7-conflict` dans les diagnostics d'événements.

## Livré
- Réconciliation du document privé existant `account_sync_documents/stats_sources` via lecture, fusion et écriture conditionnelle (révision et horodatage serveur observés). Les lectures échouées n'autorisent aucune écriture; aucun upsert aveugle sur ce chemin.
- Union des séances individuelles, de groupe, des programmes (identité participant + run), des historiques X01 et Tour de l'horloge par identifiant. Les versions contradictoires sans révision discriminante restent en conflit.
- Progression de l'Académie, révisions et compteurs quiz par profil identifié. Pas d'envoi des clés `guest`. Les modifications indépendantes de leçons sont fusionnées après acquittement commun; les compteurs divergents ne sont pas additionnés sans journal d'événements. Mise à jour de la page Académie sans reset du cours courant.
- Révisions acquittées locales par compte, événements de mise à jour UI, protection d'une modification locale effectuée pendant une requête, inventaire léger périodique, temporisation après erreur ou quota.
- Quota logique de 4 Mio par document et 32 Mio global pour stats_sources (hors index, WAL, trafic, autres tables). Dépassement = conservation locale, pas d'activation de paiement. La limite globale concerne aussi les documents existants de ce type, qui peuvent être réduits.

## Limites (P7 partiel)
- Le document `stats_sources` reste un instantané global, pas encore un transfert différentiel par séance. Les archives IndexedDB déjà compactées au-delà des listes récentes ne sont pas exportées par ce moteur. Aucun stockage supplémentaire de statistiques publiques.
- Pas de fusion exacte des agrégats historiques non journalisés, ni de suppression/reset Training propagé (l'absence est volontairement traitée comme donnée manquante). Le rapprochement des détails ne garantit donc pas encore l'égalité des compteurs globaux. Les conflits conservent la version locale et distante et émettent un statut; il n'existe pas encore d'interface de résolution manuelle. Les anciennes sauvegardes sans marqueur de restauration et anciens clients ne peuvent pas toujours être distingués des modifications nouvelles.
- Pas de nouvelle synchro des journaux/cycles Finish DO, des objectifs/brouillons, des profils enfants, du PIN parental, des classements publics ou des données Challenges spécifiques hors historique existant. Les résultats Challenge présents dans les séances Training ou History V4 bénéficient des moteurs correspondants. Les données invité restent locales pour cette extension de sync. La première attribution des anciennes clés brutes suit le mécanisme historique de namespace du compte; une séparation entièrement physique de tous les stores reste à faire.
- Le miroir local existant est conservé; un appareil avec localStorage saturé peut refuser l'hydratation. Une migration future vers des documents par séance et un journal de suppression est nécessaire.

## Validation
Tests `tests/training-sync-p7.cjs` (politique et code CAS exécuté avec simulation PostgREST), compilation TypeScript stricte de la politique isolée, transpilation des fichiers modifiés et régressions P1-P6. SQL non exécuté sur PostgreSQL réel, build complet non effectué, pas de test réel multi-appareils. Le patch ne modifie aucun paramètre de facturation et ne garantit pas la gratuité illimitée.
