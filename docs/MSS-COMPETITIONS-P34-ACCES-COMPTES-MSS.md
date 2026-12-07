# MSS Compétitions — P34 : accès photos liés aux comptes MSS

**Référence unique : `Darts-Counter-V7(71).zip`.** Appliquer uniquement ce patch différentiel, sans rejouer P32/P33.

## Audit de V7(71)

- Le code P33 de création des invitations se trouvait dans `functions/api/public-competitions/photo-access.ts`, mais le front appelle `/api/public-competitions/:id/photo-access`. Cette route dynamique n'existait plus ; la gestion des invitations ne pouvait donc pas fonctionner.
- La route P33 autorisant la consultation privée et les dépôts des collaborateurs existait dans `functions/api/public-competitions/photos/[[path]].ts`, **pas** à l'adresse appelée `/api/public-competitions/:id/photos/:photoId` ; la route dynamique en place était restée en version P32 (propriétaire seul).
- P34 restaure les deux routes **dans `[id]`**, en gardant les prérequis R2, les garde-fous sur les fichiers et les droits des anciens codes P33.
- P34 désactive aussi les deux anciennes routes orphelines en répondant explicitement `404` (pour éviter des erreurs de compilation dues à leurs imports déplacés). Ces fichiers pourront être supprimés ultérieurement : `functions/api/public-competitions/photo-access.ts` et `functions/api/public-competitions/photos/[[path]].ts`. L’archive différentielle ne contient pas d’opérations de suppression ; ces copies restent désactivées et ne sont pas utilisées par les URLs de l’application.

## Nouveau fonctionnement

1. L'organisateur publie son tournoi et ouvre **Administration > Photos des rencontres > Accès équipe**.
2. Il choisit le collaborateur, le niveau `reader` (lecture) ou `contributor` (lecture + ajout), une durée de 1, 7 ou 30 jours et **Compte MSS (conseillé)** (par défaut). Il transmet le code **privément**.
3. Le collaborateur se connecte à son compte MSS dans l'application, ouvre une fiche de match et saisit le code **une seule fois**. Cloudflare interroge `Supabase Auth /auth/v1/user` à chaque requête sécurisée et associe le code à l'UUID MSS vérifié. Le code seul ne donne plus d'accès aux photos privées.
4. Ce collaborateur retrouve ensuite son autorisation en se connectant à **ce même compte MSS**, depuis un autre navigateur ou téléphone, sans recopier le code. L'organisateur peut révoquer ou laisser expirer l'accès à tout moment. La révocation est appliquée côté serveur à la requête suivante.
5. En mode `contributor`, les nouvelles photos sont **privées par défaut**. Impossible de remplacer une photo existante, de publier au QR ou de supprimer du cloud.
6. Le type **Code temporaire classique** garde le comportement P33 pour les personnes ne disposant pas de compte (code stocké uniquement pour la session locale). Les codes P33 déjà émis continuent d'être acceptés.

## Sécurité et limites

- Les deux variables serveur **`SUPABASE_URL` et `SUPABASE_ANON_KEY`** doivent être disponibles à Cloudflare Pages. Elles sont déjà déclarées dans le `wrangler.toml` fourni avec V7(71) ; contrôler les paramètres du projet lors du déploiement effectif. La clé `anon` est publique ; aucune clé de service ou mot de passe n'est introduit.
- **Aucun droit sur l'édition des scores, l'administration générale, les règles ou la publication spectateur** n'est attribué par ces invitations. Les scores passent toujours par le système d'administration et les validations Match Connect existants. La délégation sécurisée de saisie de résultat nécessite un flux distinct de **proposition / vérification / validation**.
- Les photos ne sont accessibles que pour une compétition publiée, et une rencontre présente dans son instantané public. Si la liste des rencontres a changé, republier depuis l'organisateur avant de synchroniser les justificatifs.
- Le navigateur stocke le code classique P33 en session ; les invitations personnelles P34 sont liées à l'UUID de compte côté R2. Le code personnel n'est pas persisté en local après son activation.
- Un code personnel est attribué au **premier compte MSS qui l'active**. L'organisateur doit le transmettre de manière privée et peut vérifier l'état « Compte MSS activé » avant de le révoquer si nécessaire. Pour lier l'invitation à une adresse cible à l'avance, il faudra un flux de validation d'identité supplémentaire.

## Vérification

```sh
npm run test:competition-evidence:p32
npm run test:competition-photo-access:p33
npm run test:competition-photo-account:p34
node --experimental-strip-types tools/test-competition-photos-matchconnect-p31.mjs
node --experimental-strip-types tools/test-competition-admin-results-v1.mjs
```

Les tests utilisent une R2 simulée et ne remplacent pas un essai sur deux comptes réels / deux téléphones après déploiement. Aucune mise en production ni mise à jour de la base distante par ce patch.
