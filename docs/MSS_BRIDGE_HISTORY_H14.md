# H14 — Match Connect : une seule vue du compte
Base : Darts-Counter-V7(10)(1).zip (H13 présent).

## Ce qui change
- Le compteur, l'onglet Parties, les filtres, la sélection d'un match ou d'un lot et le scan utilisent la même projection locale dédupliquée du compte MSS connecté. Les stats complémentaires d'une autre partition sont visibles et les parties ne disparaissent plus de cette liste lors d'un changement de profil local.
- Hors connexion, seul le profil hors ligne courant est lu. Les données d'un autre compte ne sont jamais intégrées.
- Joueurs : association explicite à un profil MSS pour toutes les archives locales du compte, en utilisant le résolveur H9 existant. Les conflits locaux sont indiqués ; la décision est confirmée, la session vérifiée et le bilan externe recalculé. Les anciennes observations cloud ne sont pas supprimées. Les contrôles avancés du profil courant (y compris les anciens outils) sont conservés.
- Les imports JSON/XML manuels et l'export de fichier restent attachés au profil courant, dont le libellé est précisé. Le retrait est possible seulement pour une copie présente dans le profil courant : les autres copies et le cloud restent intacts. Pas de suppression globale.
- Ni modification du pilote Android H12, ni augmentation de la vitesse du scan natif, ni changement du schéma de stockage ou de History V4.

## Validation réelle
1. Connecter le compte MSS, ouvrir Match Connect → Parties. Comparer le nombre avec Historique → Parties externes.
2. Changer de profil local dans le même compte : la liste doit rester identique, sans doublons.
3. Choisir une partie provenant d'un autre profil et demander ses stats ou ses impacts ; le pilote doit retrouver la carte source et le résultat doit enrichir le même match logique.
4. Dans Joueurs, retrouver Sam ou Alex, choisir le bon profil MSS, confirmer. Contrôler le bilan externe de ce profil et le bilan combiné X01. En cas de doublon d'identité dans un même match, celui-ci reste exclu des agrégats du profil concerné.
5. Déconnecter le compte : vérifier que les parties du compte ne sont pas exposées dans l'archive hors ligne.
6. Synchroniser manuellement si nécessaire ; les choix cloud divergents restent soumis à validation.

## Tests
12 suites Node 24 (H1, H2, H63, H64, H65-H7, H8, H9, H10, H11, H12, H13, H14). H14 utilise 47 résultats synthétiques, deux partitions du même compte, un autre compte et deux profils hors ligne ; vérifie les compteurs, le ciblage, les conflits, les stats et les copies locales. Les contrats React sont vérifiés statiquement, sans test de rendu ou IndexedDB réel. Le build complet et la validation Android réelle restent à faire (dépendances et SDK absents).
Aucun nouveau fournisseur automatique n'est déclaré compatible sans partie réelle de référence.
