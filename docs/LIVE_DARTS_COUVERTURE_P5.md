# LIVE SPORTS — P5 : couverture vérifiable et reprise historique

Base : Darts-Counter-V7(29).zip. Copier les fichiers du patch à la racine du projet en préservant leurs chemins, puis déployer l'application et les Pages Functions ensemble. Aucun nouveau secret, binding R2 ni nouveau Worker requis. Le Worker de synchronisation existant continue ses deux tâches planifiées.

## Consultation
LIVE SPORTS > FLÉCHETTES > RÉSULTATS > COUVERTURE. Sélectionner un mois (depuis 1975), ou cliquer sur un mois de l'inventaire annuel. Les archives V2 sont lues indépendamment des filtres de recherche. Les six partitions par page sont cumulées sans doublon de clé dans l'interface. Cliquer sur une source pour détailler ses pays. Les pays correspondent au pays déclaré de la compétition, pas à la nationalité des joueurs.

- GET `/api/sports-live/darts/coverage?period=2026-11` : consultation publique en lecture seule, cache 180 secondes ; curseur opaque `cursor` de la réponse `nextCursor` pour la suite.
- Inventaire annuel : jusqu'à 1000 objets R2. Si tronqué, un mois non listé reste inconnu. Les partitions illisibles ne sont pas des zéros. Comptage des lignes valides V2 par source, sans prétendre dédupliquer les mêmes matchs entre sources. L'ancienne archive V1 et les résultats uniquement en mémoire ne sont pas inclus. Un mois absent ne signifie pas qu'aucune compétition n'a eu lieu.
- Les compteurs sont exacts pour les partitions valides effectivement lues, pas une photographie atomique de l'ensemble : des écritures peuvent intervenir pendant le parcours.
- Les derniers rapports de collecte sont conservés sous `sports-live-results/v2/coverage/runs/<source>/<mode>.json`. Ils ne contiennent ni clé API, ni URL de flux, ni erreurs brutes ni données personnelles. Les rapports P5 apparaissent après les prochaines collectes ; pas de reconstruction fictive du passé. Les flux de scores DartsAPI, DartUP et DartConnect sont distingués du catalogue DartConnect calendrier seul. Un flux configuré n'est pas une preuve qu'il fonctionne. Les rapports partenaires peuvent être partiels (par ex. direct périmé, export tronqué), même si certains scores sont valides. Les autres fournisseurs/imports sont comptés lorsqu'ils ont des partitions V2 ; ils n'ont pas encore de télémétrie de collecte individuelle.

## Reprise ciblée d'un mois DartsAPI (administrateur)
Le rattrapage automatique existant reste inchangé dans sa cadence. En cas de mois absent ou de collecte récente paginée inachevée, utiliser une reprise ciblée protégée par le secret existant `LIVE_OFFICIAL_INGEST_TOKEN`, côté administration uniquement. Ne jamais intégrer ce secret dans le frontend, ne pas le publier dans Git.

Exemple shell (variables d'environnement déjà configurées localement) :

```sh
curl --fail-with-body -X POST "$LIVE_SYNC_TARGET/api/sports-live/darts/results-sync" \
  -H "Authorization: Bearer $LIVE_OFFICIAL_INGEST_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"mode":"repair","period":"2024-08"}'
```

La reprise est limitée à trois pages par appel ; si `runs[0].completed` est faux et `nextCursor` non nul, relancer avec le même `period` et `cursor` égal à ce curseur (encoder en JSON). En cas d'erreur de quota ou de forfait, arrêter et vérifier l'accès. Le curseur de reprise ciblée est géré par l'administrateur, sans déplacer le checkpoint du rattrapage planifié. La répétition d'un lot remplace les mêmes identifiants dans R2, sans purge. La fin de pagination signifie seulement que le fournisseur a terminé la fenêtre interrogée (le forfait peut restreindre les dates), pas que tous les tournois du mois sont couverts.

DartUP et DartConnect : continuer les collectes autorisées et les imports historiques prévus dans les précédents patches. Pas de scraping, pas de nouveau flux externe ni de licence accordée par ce patch. Un véritable rattrapage automatique par mois pour ces partenaires requiert leur interface historique autorisée.

## Tests hors ligne
- `node tools/test-live-darts-sync-route-v254.mjs` (V254 + P5 : inventaire, pagination, erreurs R2, pays, accès restreint, reprise protégée)
- `node --experimental-strip-types tools/test-live-darts-archive-v254.mjs`
- `node tools/test-live-dartconnect-partner.mjs` (P1 + P5)
- `node tools/test-live-dartconnect-details.mjs`
- `node tools/test-live-darts-player-directory-p3.mjs`
- `node tools/test-live-darts-organizations-p4.mjs`

Les deux anciens simulateurs V254 et DartConnect P1 ont été adaptés pour charger les véritables dépendances P4. Les tests utilisent des fixtures, pas les données de production. La compilation complète et le rendu sur appareil ne sont pas vérifiés. Libellés ajoutés en français, harmonisation multilingue prévue en P7. P5 porte sur les fléchettes uniquement.
