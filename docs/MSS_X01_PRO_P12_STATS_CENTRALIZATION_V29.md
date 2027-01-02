# X01 PRO P12 — contrôle d'intégration et convergence statistique (V29)
Date : 01/01/2027. Source exclusive de modification : Darts-Counter-V7(29).zip.
SHA-256 : e9afbbe61068b89e019fae9958439c41039a247a34cca29db0ee5ad065e16fa8.

## Contrôle P11
Archive de comparaison : MSS_X01_PRO_P11_STATS_CENTRALIZATION_V25.zip (SHA-256 8e8c70494969bc99337ac46f1158c5abad8dd0fb4bdf51457020cbf4c37271d4). Comparaison octet par octet des 34 fichiers livrés : 34 identiques, 0 absent, 0 divergent. P11 n'est pas réappliqué. Les fichiers P9/P10 ont également été repérés dans V29 (contrats de saisie et présentation); pas de comparaison binaire exhaustive avec leurs ZIPs. Le PDF, les cartes Records, couleurs, résumés cumulés et par manche ne sont pas redessinés par P12.

## Écarts et corrections P12
- Le normaliseur canonique, les agrégats historiques et le pont profils utilisaient des règles différentes pour les champs manquants et les alias. Nouvelle couche de preuves `x01StatEvidence.ts`: zéro réel distinct d'inconnu, numérateur et dénominateur valides, couverture des observations. Moyenne pondérée par fléchettes et points appariés; ancienne reconstitution de points à partir de moyenne enregistrée explicitement marquée estimée. Ne jamais fabriquer une intention.
- Alias d'archives stables (id/matchId, bridge autorisé), déduplication des échantillons, identités exactes et registre d'alias/liaisons Quick Party. Suppression du rapprochement automatique par homonymie/prefixe dans la source et le comparateur Online; un match ancien sans identifiant relié doit être rattaché à un profil par une preuve explicite.
- L'ancien AVG FINISH longitudinal calculait la moyenne des maxima de chaque match, pas celle des finishes. Le normaliseur lit le journal complet P11 si les participants y sont identifiés et les noms non ambigus, ou le replay Teams vérifié. Pour les nouveaux matchs complets, la sauvegarde ajoute `x01FinishTotalsV1` (nombre et somme exacts par identifiant), transmis par le codec compact `d.xf`. Un 0 documenté est différent d'une archive sans preuve. Le bloc existant sorties SO/DO/MO informe du nombre de matchs documentés. Les archives avec un seul best checkout ne sont pas extrapolées.
- Statistics Center/index canonique et pont StatsBridge : règles de scoring et taux de checkout partagés, couverture explicite dans les résultats. Cache dérivé canonique renouvelé, aucune suppression de partie ni réécriture de l'historique brut. Le comparateur préserve les champs checkout inconnus et réinitialise son cache dérivé. Les anciens formats de source avec moyenne seule disposent encore d'un repli historique non certifié; ce repli et les compteurs d'autres écrans n'ont pas tous été harmonisés.
- Compétitions : PPR à partir des couples points/fléchettes disponibles; les résultats manquants ne deviennent pas des points nuls; checkout existant préservé si le détail des volées ne fournit pas de finishes explicites. Le taux de checkout par volée reste distinct du taux de réussite des doubles visés P9. Friends/Online : taux hebdomadaire issu des échantillons locaux avec dénominateur connu et attribution profil; pas de moyenne arithmétique des taux distants.
- Aucune nouvelle section visuelle répétée. Pas de modification des règles de jeu, du flux P9, de la charte, de la navigation du P11 ou des autres sports. La seule modification au fichier X01PlayV3 ajoute un agrégat facultatif lors de la sauvegarde de match terminé.

## Contrôles effectués
Node v24.24.0 : 12 scripts ciblés réussis :
- tools/test-x01-p9-real-double-aim.mjs
- tools/test-x01-p11-centralization.mjs
- tools/test-x01-p6-rounds-pdf.mjs
- tools/test-x01-p7-rounds-remaining.mjs
- tools/test-x01-p8-records-colors.mjs (assertion obsolète « un seul panneau » corrigée : deux emplacements distincts match/manche introduits avant P12 ; pas de retrait des vérifications de couleurs)
- tools/test-x01-teams-p1.mjs
- tools/test-x01-finish-pressure.mjs
- tools/test-x01-multileg-undo.mjs
- tools/test-x01-timed-rules.mjs (17 scénarios + 752 fins de set décisif)
- tools/test-x01-recovered-compact.mjs
- tools/test-x01-p12-evidence-parity.mjs (nouveau : mêmes figures sur fixtures pour canonique/source/StatsBridge, doublons, homonymes, taux manquant, taux 0, finishes réels, codec, compétitions; I/O History simulées, pas test React)
- tools/test-stats-backup-architecture-lock-v121.mjs

Quatre scripts anciens en échec, reproduits séparément sur les fichiers originaux de V29, mêmes assertions :
- test-stats-canonical-fast-v16 : Dashboard encore exclu du chargement History.
- test-stats-x01-level-v127 : 12/13; Home lifetime level uses shared semantic helper.
- test-stats-x01-lifetime-current-v129 : 18/22; assertions structurelles sur AVG lifetime/current et libellés StatsHub.
- test-x01-hooks-hardfix-v18 : assertions statiques useMemo/reconstruction pure. Ne prouve pas un crash React en jeu; à auditer dans une phase dédiée.

npm run typecheck : bloqué ENOENT node_modules/typescript/package.json (app, vite, tools).
npm run build : contrats pré-build réussis (backup auth, cloud personnel, architecture stats/backup et démarrage cloud) ; Vite absent, code 127.
npm run test:x01-pro : bloqué au premier script par module typescript absent.
Le PDF est testé via modèle/comparatif et canevas simulé P11, pas par export graphique sur navigateur réel. Pas de validation e2e React, mobile, TV, synchronisation multi-appareils, tournoi réel ou TrainingX01Play. Aucun déploiement. La centralisation n'est pas exhaustive; ne pas assimiler ces tests à une certification de toute la V29. Aucune migration destructive des parties.

## Suite recommandée P13
Valider TypeScript/build avec les dépendances installées, reproduire sur interface réelle les résultats par profil/filtre (solo, duel, multi, teams, tournoi, local/online), et vérifier les quatre anciens contrats; décider quelles assertions anciennes sont obsolètes et quelles divergences réelles persistent. Ensuite centraliser Training X01 (moteur distinct) et les agrégats restants en respectant les périmètres et les intentions inconnues. Tester le PDF réellement exporté avec avatars et grands tableaux sur plusieurs pages.
