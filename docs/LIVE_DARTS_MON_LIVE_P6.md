# MSS — LIVE DARTS P6 : MON LIVE SPORTS

Base : Darts-Counter-V7(31).zip. Patch incrémental, sans suppression ni modification serveur.

## Utilisation
1. LIVE SPORTS → Fléchettes → RÉSULTATS → JOUEURS ou RÉPERTOIRE : utiliser les étoiles P3/P4.
2. Ouvrir MON LIVE SPORTS sous le ticker. Les onglets DIRECT, AGENDA, RÉSULTATS, ALERTES et FAVORIS exploitent les favoris enregistrés sur cet appareil. L'agenda personnalisé est un sous-ensemble des rencontres et événements chargés ; le bouton AGENDA MSS ouvre l'agenda général existant.
3. Activer les alertes si souhaité. La première observation et les changements de favoris établissent une référence sans notification rétroactive. Les alertes suivantes signalent de nouveaux résultats récents (date publiée dans les 48 heures) et directs horodatés (fraîcheur maximale de 5 minutes). Elles sont dédupliquées par identifiant de résultat/source et identifiant de direct/source, conservées localement (100 alertes, 10 000 clés de suivi sur 7 jours), peuvent être lues ou effacées. Les alertes sont détectées durant la consultation du hub Darts et ses actualisations existantes ; il ne s'agit pas de notifications push en arrière-plan.
4. Les affiliations viennent des données P4, pas de rapprochements de noms entre fournisseurs. Les favoris P3 de compétition restent liés à la saison, au pays et au fournisseur ; ceux du répertoire P4 conservent également leur région. Les organismes simplement référencés n'entraînent pas d'attribution de matchs. Les identités sans identifiant fournisseur demeurent à confirmer.

## Limites
- Aucun flux ni autorisation fournisseur supplémentaire. Seules les données chargées dans le hub, y compris les phases archive et calendrier, sont suivies. Les recherches spécifiques du moteur R2 ne sont pas automatiquement parcourues pour chaque favori ; pas d'exhaustivité mondiale garantie.
- Pas de notification système, de push application fermée, de synchronisation inter-appareils, d'alerte de qualification déduite ni d'alerte anticipée avant une rencontre. Ces fonctions nécessitent des données officielles et/ou un moteur serveur dédié.
- Les alertes représentent la détection d'une donnée récente, pas la certitude que le résultat vient juste d'être publié. Les directs sans horodatage ne sont pas affichés dans MON LIVE.
- Libellés français ; rendu sur appareil et build complet non validés ici.
- Aucun changement de configuration Cloudflare.

## Tests
`node tools/test-live-darts-following-p6.mjs` : fixtures simulées, identité fournisseur, affiliation, saison/pays, fraîcheur, calendrier, déduplication et persistance, transpilation des fichiers TS/TSX P6.
