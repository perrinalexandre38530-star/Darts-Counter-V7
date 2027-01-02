# MSS · X01 PRO P14 — audit et parité statistique
Date : 02/01/2027. Base de modifications exclusive : Darts-Counter-V7(1)(1).zip (293 484 947 octets ; SHA-256 c108de5c1618af5309155727c2ec77f40cc1d119b4ad219dc6ae7e7109dc8243).

## Intégration de P13
L'archive de livraison MSS_X01_PRO_P13_STATS_UNIFICATION.zip (SHA-256 b9c94b1fad9a47d426f49cf5b378802ceadb71757c45e4a035f4e90def4772ef) a été comparée fichier par fichier à la base : 23/23 identiques avant modification. Elle a servi uniquement à ce contrôle ; aucun fichier P13 ancien n'a été recopié. P14 est un différentiel de la nouvelle base, sans suppression ni migration destructive.

## Corrections
- Training X01 : le sélecteur X01DoubleAimPicker existant est réutilisé après validation de la volée (même en cas de BUST ou de finish). Retour ne valide rien. Confirmer conserve « non précisé » ; « Aucun autre double » affirme explicitement qu'aucun double supplémentaire n'était visé. Un checkout réel au double est établi automatiquement. Les autres impacts ne permettent pas de deviner l'intention. Un BUST au zéro invalide est verrouillé immédiatement comme un dépassement ou un reste de 1. Les cartes d'impacts S/D/T sont réinitialisées lors d'une nouvelle séance ; redémarrage du groupe avec un seul participant corrigé.
- Le journal conserve la cible distincte du segment touché ; la normalisation successive garde null, nombre et absence. Les entrées synthétiques ne sont pas transformées en preuves. Le même identifiant de séance alimente TrainingStore, projection détaillée et Historique ; un seul upsert History, avec télémétrie et métadonnées de la séance détaillée. Le stockage de secours conserve les volées exactes dans la limite du quota ; ne reconstitue pas de volées artificielles.
- Rejeu unifié : opportunité de checkout par volée ≠ tentative de finish au double ≠ tentative de double de préparation. Le moteur commun summarizeAimedDoubles calcule les tentatives et réussites par secteur. Statistics Center Training : statistiques dans IMPACTS et détail de séance, avec minimum confirmé et taux indisponible si couverture incomplète. Le taux de la cohorte intégralement qualifiée (et son volume) est affiché séparément, comme le profil X01 PRO. Le Training demeure exclu des niveaux X01 compétitifs.
- Historique / profil / centre : pour les archives sans projection de doubles complète, récupération individuelle via recoverX01Archive, la même validation que le PDF PRO. Les points, fléchettes, impacts, opportunités et finitions proviennent alors de ce rejeu exact. Les archives incompatibles restent sur le résumé disponible ; pas d'intention inventée. L'ancien lecteur X01 et le comparateur utilisent aussi la projection canonique quand disponible. Comparateur : ligne doubles visés sur cohortes qualifiées, couverture, cache V7.
- Compétitions : résumé lié enrichi sur id de joueur exact, taux de doubles visés calculé seulement sur preuve complète, taux de checkout par volée non affiché si le numérateur ou dénominateur est inconnu. Bilan du tournoi ne divise plus des réussites connues de périmètres différents par des opportunités partielles.
- Teams, couleurs, fond, scoreboard, records et export PDF : moteur de calcul et composants de présentation existants conservés, pas de réagencement des pages. La parité du modèle PDF/History est testée, non son rendu graphique. Aucune modification hors périmètre.

## Quatre tests anciens : diagnostic, pas de masquage
| Script | Cause | Résolution |
|---|---|---|
| test-stats-canonical-fast-v16 | ordre des exclusions changé ; cap désormais 5000 (deux chemins), caches v5/v6 et version SW remplacés par évolutions ultérieures | test de présence des quatre exclusions indépendamment de l'ordre, cap commun et deux usages, clés actuelles + invalidation par empreinte, conservation/renouvellement du shell. Les autres assertions demeurent. |
| test-stats-x01-level-v127 | ancien appel Home et branche StatsHub remplacés par sélecteur canonique 501 DO | vérifier les vrais appels, current501DOAvg3D et branche étoile sans moyenne lifetime. |
| test-stats-x01-lifetime-current-v129 | ancien fallback arithmétique et libellés périmés | tester projection officielle lifetime pondérée, fallback pondéré, référence actuelle 501 DO/10, et étoile sans lifetime ; conserver smoke test 55 matchs et périmètre 10. |
| test-x01-hooks-hardfix-v18 | deux useMemo de simples libellés et reconstruction directe | correction du composant : libellés calculés sans hooks et restauration memoX01DartsForStats. Test original inchangé. |
Le test P12 utilise désormais le véritable normaliseur dans son harnais VM, conformément à la dépendance ajoutée au lecteur historique. Aucun fichier de test ne force un PASS, aucun test défaillant n'a été neutralisé.

## Tests exécutés (Node v24.24.0)
- PASS : tools/test-x01-p14-end-to-end.mjs
- PASS : tools/test-x01-p13-unification.mjs
- PASS : tools/test-x01-p12-evidence-parity.mjs
- PASS : tools/test-x01-p11-centralization.mjs
- PASS : tools/test-x01-p9-real-double-aim.mjs
- PASS : tools/test-x01-p8-records-colors.mjs
- PASS : tools/test-x01-p7-rounds-remaining.mjs
- PASS : tools/test-x01-p6-rounds-pdf.mjs
- PASS : tools/test-x01-teams-p1.mjs
- PASS : tools/test-x01-finish-pressure.mjs
- PASS : tools/test-x01-multileg-undo.mjs
- PASS : tools/test-x01-timed-rules.mjs
- PASS : tools/test-x01-recovered-compact.mjs
- PASS : tools/test-stats-canonical-fast-v16.mjs
- PASS : tools/test-stats-x01-level-v127.mjs
- PASS : tools/test-stats-x01-lifetime-current-v129.mjs
- PASS : tools/test-x01-hooks-hardfix-v18.mjs

17 scripts ciblés, 17 réussis. P14 teste qualification réelle, préparation, BULL tenté/manqué, BUST sans faux MISS, JSON et double normalisation, inconnus, synthétiques, fallback TrainingStore, exclusion/correspondance de profil, déduplication, rejeu individuel 301 et égalité avec profil/centre, compétition et données PDF (3/4, 75 %). P9 vérifie moteur et rebuild/correction, archive et online. Les scripts P6/P7/P8/P11 incluent des assertions de contrat source, pas des captures visuelles. Les scripts Teams, finish pressure, undo multileg et timed rules sont passés. 
Contrôle supplémentaire Training Labs : test-training-private-session-cards-v267 échoue sur le libellé ancien « MES SÉANCES » dans TrainingLabConfig.tsx, inchangé dans P14. Non corrigé (navigation Training Lab hors périmètre), ni compté comme couvert.
- npm ci --offline --ignore-scripts --no-audit --no-fund : échec ENOTCACHED (zustand 5.0.11) ; pas de dépendances complètes.
- npm run typecheck : échec ENOENT node_modules/typescript/package.json (app, vite et tools).
- npm run build : précontrôles backup/auth/cloud/sync exécutés avec succès, arrêt « vite: not found ». 
- npm run test:x01-pro : arrêt dès test-x01-floating-stats.mjs (« Cannot find module typescript ») ; les scripts ciblés indépendants ci-dessus ont réellement été exécutés.
- Non certifié : compilation TSX complète, rendu et clics réels portrait/paysage/TV, export PDF imprimé, appareils synchronisés, reprise Training après fermeture, tournois réels live et annulations UI. Les anciennes archives sans preuve de cible restent inconnues, même si leurs impacts sont disponibles. La récupération ne fusionne pas automatiquement des journaux locaux/serveur divergents. Les anciens écrans Training non routés restent inchangés. Tester avec données utilisateur avant déploiement.

## Installation et QA
Extraire à la racine du dépôt issu de Darts-Counter-V7(1)(1).zip ; conserver les chemins. Sauvegarder le dépôt. Exécuter npm ci puis npm run typecheck, npm run build, npm run test:x01-pro et node tools/test-x01-p14-end-to-end.mjs. Test manuel recommandé : 501 DO Training, préparer D16 depuis 50 par S18 sans viser le Bull ; rejouer en déclarant Bull manqué ; valider BUST de première flèche sans padding ; terminer et consulter IMPACTS, SÉANCES, comparaison, historique. Vérifier 301/501 SO/MO, groupe/replay, Teams et PDF, en particulier les couleurs et les avatars. Aucun déploiement réalisé.
