# MSS Compétitions — P36 · Navigation Administration + matchs de classement manuels

## Base
- Référence : `Darts-Counter-V7(73).zip` + patch `P35` appliqué.
- Installer ce patch **après P35**, sans écraser les nouveautés Match Connect/OCR.

## Administration
Six onglets internes (seulement pour les compétitions classiques) :
- Matchs & scores : recherche, éditeur, planning, photos, OCR.
- Tirages & classement : tirages, croisements par tour, consolante, BO par tour, **création manuelle des matchs pour la 3e/5e/7e/... place**.
- Règles : BO global, barèmes, qualification, départages.
- Joueurs : participants.
- Accès & équipe : invitations, propositions, coadministrateurs.
- Général : identité, étapes du cycle de vie, reconstruction du calendrier.

## Créer un match de classement à la main
Administration → Tirages & classement → Ajouter un match de classement.
1. Choisir la place (3–128).
2. Choisir les sources : perdants de matchs de phase finale, ou deux joueurs fixes.
3. Pour la 3e place, les perdants des demi-finales sont proposés automatiquement si les deux demi-finales sont identifiables.
4. Ajouter : la rencontre est enregistrée avec `phase=placement`, `placementRank`, et sa provenance. Elle apparaît dans **Matchs & scores (filtre Classement)** et dans le **Tableau → Matchs de classement**.
5. Lorsque les demi-finales sont terminées, le moteur résout automatiquement leurs perdants. Le score est ensuite modifiable via l'éditeur de match.
6. Le bouton Supprimer est disponible pour les matchs **ajoutés manuellement**, encore **non joués** et **sans dépendance**. Les matchs automatiques existants restent protégés.

## Conservation / limites
- Aucun tirage principal ni résultat terminé n'est effacé lors de l'ajout.
- Cette fonction permet des matchs manuels à deux joueurs ; elle **ne génère pas automatiquement un tournoi complet de classement pour toutes les places** (par exemple 5e à 8e). Ces rencontres doivent être ajoutées individuellement ou configurées à la création.
- Pour corriger un résultat déjà joué, utiliser Matchs & scores.
- Contrôles effectués : tests ciblés du moteur de placement et vérification syntaxique TSX/TS. Tests visuels de l'application et compilation Vite complète non effectués.
