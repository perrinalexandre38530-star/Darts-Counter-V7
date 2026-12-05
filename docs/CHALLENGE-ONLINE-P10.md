# Challenge Online P10 — notifications de salles, pays et confidentialité

Base : `Darts-Counter-V7(26).zip`. Extraire les fichiers du patch à la racine du dépôt. Appliquer la migration **avant** de déployer le frontend et les fonctions Pages ensemble :

```powershell
npx wrangler d1 execute multisports-challenge --remote --file=./cloudflare/challenge-online-p10.sql
```

La migration crée une table de lectures et un index, sans effacer de données. Le schéma D1 complet contient aussi cette définition.

## Notifications et filtres

- Compteur sur l'onglet MATCHS et volet compact dans MES SALLES ; accès direct à la salle et lecture synchronisée. Actualisation toutes les 30 s, au retour au premier plan et après changement d'état local.
- Notification de salle complète, match commencé, terminé ou annulé. Seul le dernier état pertinent de chaque salle non expirée est notifié : ce n'est pas un historique exhaustif, ni une notification push. Aucun événement par fléchette. Au maximum huit notifications visibles simultanément ; les suivantes apparaissent après lecture. La lecture est personnelle, idempotente et limitée aux membres de la salle. Le serveur renvoie l'identité authentifiée pour isoler les comptes dans l'interface.
- Filtre géographique mondial/pays du publieur, avant tri et pagination. Les options proviennent des publications correspondant au mode, à la période, à l'origine et, si sélectionné, au règlement. Le pays est la dernière valeur connue des records individuels publics du publieur (non vérifiée et non figée à la date du match). Les joueurs sans pays connu restent visibles en mode MONDE ; aucun pays n'est attribué aux autres participants. Pas de lecture des classements privés. Le classement du relais respecte toujours les règles, la période et l'origine.

## Confidentialité — périmètre multijoueur

- La suppression de compte déclenchée depuis l'application avec une session Supabase valide appelle d'abord l'API D1 authentifiée. La purge atomique D1 retire les publications multijoueurs de ce compte, les salles privées auxquelles il appartient (y compris les salles hébergées par autrui, qui contiennent son pseudonyme et son identifiant), les index de membres et les lectures concernées. Les rapports publics anonymisés publiés par d'autres personnes sont conservés. Une publication d'une salle supprimée ne peut pas être réinsérée par le traitement d'une requête périmée.
- Échec de cette pré-purge : la suppression du compte est interrompue et les données locales ne sont pas effacées par le hook. La purge et la suppression du compte NAS/Supabase ne constituent pas une transaction distribuée : si la seconde étape échoue, les salles déjà purgées ne sont pas récupérées. Le flux NAS seul, sans identité Supabase disponible, ne peut pas être rattaché à un identifiant Challenge distant par cette procédure. Les suppressions réalisées directement en dehors de l'application doivent être raccordées côté services d'authentification ; les données des challenges individuels et R2 ne font pas partie de cette purge ciblée.

## Tests et limites

- Suites API P3, P4, P5, P6, P7 et P8/P10 avec SQLite et authentification simulée ; tests Triple Impact ; migration P10 appliquée deux fois ; tests des transitions de salle, accès tiers, lecture idempotente, pays et purge des salles. Contrôle syntaxique des fichiers TS/TSX modifiés avec TypeScript transpileModule.
- Le build complet, le déploiement, la suppression réelle de compte sur tous les backends et les tests visuels et multijoueurs sur appareils réels ne sont pas exécutés ici. La couverture des 54 modes acquise au P8 est conservée. Pas de nouvelles règles de jeu.
