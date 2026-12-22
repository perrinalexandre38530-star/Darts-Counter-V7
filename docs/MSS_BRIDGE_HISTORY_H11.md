# Match Connect H11 — qualification des connecteurs

Référence : Darts-Counter-V7(3).zip. Les sept fichiers source H10 et son test correspondent exactement au patch précédent. Aucun changement Android, backend, cloud ou base de données ; le pilote H8 de Compteur de fléchettes conserve son fonctionnement et son logo natif.

## Parcours
Dans Match Connect → Mes parties → bouton dossier (Fichiers et diagnostic) → Tester une autre application :
1. Nom de l’application et version si connue.
2. Ajouter la capture de l’historique puis le résultat d’une même partie terminée ; ajouter les pages de stats/impacts si disponibles (8 écrans, 4 Mo par fichier, 16 Mo par lot).
3. Vérifier les aperçus. Masquer les identifiants, notifications et informations privées inutiles à la source.
4. Confirmer et créer le JSON de diagnostic ; le partager volontairement pour développer le connecteur. Aucune transmission automatique. Les captures restent brutes (elles peuvent contenir des métadonnées), le XML est réduit aux groupes texte du paquet racine, pas aux autres applications ni aux attributs bruts.
5. En présence de XML pour un adaptateur validé, le bouton de rejeu teste les résultats et le nombre de rapports, sans enregistrer. Les captures image ne sont pas interprétées automatiquement dans cet outil.

Seul Compteur de fléchettes est actuellement enregistré comme adaptateur opérationnel. Les diagnostics des autres apps ne deviennent ni des matchs ni des entrées dans le menu Applications. Leur schéma est distinct et le circuit d’import les refuse. La prochaine app ne pourra être activée qu’après avoir obtenu et validé ses vrais écrans (historique, détail, stats, cas limites, reprise et dédoublonnage).

## Tests
`node --experimental-strip-types tools/test-match-connect-history-h11.mjs` (Node 24).
Tests H1, H2, H6.3, H6.4, H6.5/H7, H8, H9, H10 et H11 exécutés avec succès. Les tests de DOM et les branchements UI sont contrôlés par des fixtures/statique ; pas de build Vite complet ni de test sur téléphone dans cet environnement.
