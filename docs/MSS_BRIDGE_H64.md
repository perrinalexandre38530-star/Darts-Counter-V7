# MSS Match Connect H6.4 — ZIP102

Extraction à la racine du dépôt. Le pilote natif H6.3 du ZIP102 est conservé ; reconstruire le bundle Android via :
```powershell
powershell -ExecutionPolicy Bypass -File .\tools\install-history-pilot-h3.ps1
```
Ne pas désinstaller l'application pilote. Aucun changement de DB, migration SQL, History V4 ou identifiant historique.

## Test sur téléphone
1. Match Connect > Parties > ouvrir une partie Express > Récupérer les stats ou Récupérer stats + impacts. La récupération est présélectionnée pour cette seule partie. Autoriser la lecture, puis démarrer.
2. Ouvrir Tous les jeux dans l'app source si nécessaire. Le pilote recherche la carte exacte et n'ouvre pas les autres détails ; il peut devoir défiler.
3. Revenir dans MSS, Voir le lot, examiner le résultat et enregistrer. La fiche du match enrichi est réouverte. La validation optique explicite reste obligatoire.
4. Dans Historique > Parties externes, ouvrir cette même partie : les actions identiques sont disponibles sur Android (impacts Android 14+), et le détail se rafraîchit après validation.
5. Associer les noms à leurs profils locaux une seule fois dans Match Connect > Joueurs et enregistrer les associations.
6. Stats > Dashboard / X01 multi ou fiche profil local : ouvrir Bilan X01 · MSS + imports. Les parties natives et les imports associés sont comptés ensemble dans ce bilan toute règle X01 ; la moyenne est pondérée par fléchettes documentées. Les résultats Express ne contribuent pas aux stats inconnues.
7. Le graphique des impacts combinés présente uniquement les secteurs documentés, et indique le nombre de rapports par secteur. Les coordonnées individuelles et l'ordre des lancers ne sont jamais inventés.
8. Si un autre lot est en cours, le terminer d'abord. La récupération ne remplace jamais automatiquement un brouillon natif.

## Périmètre
- Le bilan est une projection en lecture seule. Pas de modification des KPI de référence 501 Double Out, classement, calculs de niveau, historique natif, ni statistiques de tous sports.
- Les doublons externes de même identifiant sont consolidés. Les rapprochements natif/externe avec même profil, format compatible, dates à moins de 30 min (ou date inconnue) sont exclus par prudence et signalés. Aucun identifiant commun entre applications : des matchs distincts peuvent être écartés, d'autres doublons non détectés.
- Les moyennes sources arrondies sont utilisées telles quelles. Les données manquantes ne sont pas assimilées à zéro.
- H6.5 : un premier graphique sectoriel combiné est disponible dans ce bilan, l'intégration complète dans les autres graphiques DARTS IMPACT reste à poursuivre.
- Tests Node : H1, H2, H6.3, H6.4. H6.4 couvre le ciblage exact, la sélection de partition, les totaux et impacts, la pondération et les cas ambigus / chevauchements. Contrats UI contrôlés statiquement. Pas de build TSX/Vite ni de test instrumenté Android disponible ici.
