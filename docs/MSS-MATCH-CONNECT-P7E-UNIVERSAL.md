# MSS MATCH CONNECT P7E — Universal (ZIP 33)

Patch ciblé : aucun changement dans le moteur History, les sauvegardes, les migrations SQL, les fonctions Edge ou les Pages Functions. Les modèles P7D existants restent compatibles (même clé de stockage, même schéma local).

## Parcours
TOURNOI → ADMINISTRATION → SAISIE SCORE → MATCH CONNECT / PHOTO SCAN → RAPPORT DE MATCH TERMINÉ · OCR PAR ZONES.

1. Charger la capture finale X01 en legs. Choisir la source ou demander « Identifier l’application (OCR) ». Une suggestion de source ne repose que sur un libellé reconnu avec confiance suffisante ; elle doit être confirmée. L'absence de suggestion n'est pas une erreur. La disposition visuelle n'est pas identifiée automatiquement.
2. Charger un modèle local de mêmes dimensions, vérifier ses zones ; ou calibrer les zones et lancer l'OCR. Le modèle fictif de diagnostic P7C reste accessible via son bouton, avec transfert désactivé. Aucun modèle réel n'est préinstallé sans capture de référence vérifiée.
3. Pour un rapport multipages, ajouter la première page relue avec le score final, puis les pages complémentaires (jusqu'à six). Chaque page doit comporter deux noms distincts, alignés sur les mêmes adversaires, et relever du même match complet. Les scores des pages complémentaires peuvent être absents, mais s'ils sont présents ils doivent correspondre à la première page. Ne pas saisir de statistiques d'un leg isolé.
4. Regrouper les pages : aucune addition de statistiques, les champs en conflit sont exclus. Les nombres équivalents (62,45 et 62.450) sont normalisés ; zéro reste une valeur. Les statistiques peuvent être corrigées dans le résumé ; le score et les identités sont verrouillés dans le résumé multipages. Pour les corriger, retirer les pages concernées et les relire. Une page complémentaire seule ne permet pas de finaliser le regroupement ; conserver une première page de résultat ou vider la liste et recommencer.
5. Confirmer puis charger le rapport pour validation. L'organisateur valide ensuite le résultat officiel dans le formulaire existant. Les pages sont conservées en mémoire uniquement et perdues quand on quitte l'éditeur. Le regroupement ne prouve pas l'identité réelle du match : la vérification humaine est indispensable.

## Échanger les modèles
- Exporter les modèles locaux en JSON `mss.match-connect.report-templates.v1` ; importer ce fichier sur un autre appareil.
- Limite : 40 modèles ; conflits d'identifiant ou de nom rejetés avant écriture ; géométries identiques ignorées. Aucun remplacement silencieux. L'export inclut uniquement identifiant, application, libellé, dimensions et zones ; éviter d'inclure des noms personnels dans le libellé.
- Les modèles restent locaux, pas de synchronisation cloud automatique. Les images et données de match ne sont pas incluses. Aucun modèle fournisseur vérifié n'est fourni.

## Tests et installation
Intégrer les fichiers, publier normalement. Aucun SQL, secret, déploiement Edge ou compilation Android spécifique nécessaire. L'OCR navigateur charge Tesseract via le CDN existant ; une connexion peut être nécessaire au démarrage.

Tests ciblés : `tools/test-match-connect-universal.ts`, `test-match-connect-report-templates.ts`, `test-match-connect-finished-report.ts`, `test-match-connect-p7b.ts`, `test-match-connect-p8c3c.ts`. Exécutés après transpilation TypeScript en CommonJS isolé. Contrôle strict du moteur effectué. Le build complet et les tests navigateur/appareil sur captures réelles ne sont pas validés par ce patch.
