# P32 — Justificatifs photo partagés, sans régression Match Connect

**Base de référence exclusive :** `Darts-Counter-V7(62)(1).zip`. Appliquer P32 directement sur cette base (sans réappliquer P30/P31).

## Fonctionnement

- Capture caméra / galerie : toujours conservée **localement** dans IndexedDB. L’OCR Tesseract et l’éditeur de résultats existant restent inchangés.
- Pour une compétition déjà **publiée avec le QR spectateur**, l’organisateur qui détient la **clé de publication enregistrée sur cet appareil** peut sélectionner **☁ Synchroniser**. Cette action envoie la photo compressée dans le bucket R2 lié à Cloudflare Pages.
- La photo cloud est **privée par défaut**. L’organisateur peut cliquer **👁 Publier au QR** après un avertissement de confidentialité ; seule une photo ainsi publiée apparaît chez les spectateurs. **🔒 Rendre privée** retire aussitôt cette visibilité. La suppression cloud et la suppression locale sont indépendantes.
- Les spectateurs ne voient que les photos publiées ; ils ne reçoivent jamais la clé de publication, ne peuvent pas lister les photos privées, ni envoyer, modifier ou supprimer les justificatifs.
- Sur un autre appareil administrateur, la clé n’est **pas automatiquement transférée** : les photos publiées restent visibles mais les photos privées et leurs commandes ne le sont pas. Cette première version ne crée pas de partage multi-administrateur de clé.
- Le scanner OCR peut relire les photos privées déjà synchronisées sur le même appareil administrateur ; aucune lecture OCR ne valide un score automatiquement. Les imports `mss.match.v1` passent toujours par Match Connect.

## Déploiement

1. Conserver `USER_DATA_BUCKET` (même binding que la publication spectateur existante) sur Cloudflare Pages. La synchronisation cloud **nécessite R2** ; le fallback KV des anciennes publications ne suffit pas pour les photos.
2. Déployer la nouvelle route Pages Function `functions/api/public-competitions/[id]/photos/[[path]].ts` avec le frontend. **Aucune migration SQL et aucun secret supplémentaire requis.**
3. Publier ou conserver un tournoi dans l’application administrateur : la clé est enregistrée localement par le flux existant de publication. Ouvrir un match > Photos / Scan > Synchroniser.
4. Ne publier au QR qu’après avoir vérifié les données personnelles visibles sur la photo. Vérifier depuis un navigateur privé ou autre téléphone.
5. Vérifier les tests `npm run test:competition-evidence:p32` et les tests existants P30, P31 et Match Connect avant mise en production.

## Limites assumées

- Pas de synchro cloud avant publication du tournoi ; les photos restent locales.
- Maximum 12 photos par rencontre, 4 Mo par photo côté R2 (images WebP/JPEG/PNG uniquement). L’application compresse les images acquises sur l’appareil.
- Cette version ne reconstitue pas les photos privées sur un appareil sans clé ; elle ne met pas en place un système de délégation d’administration ou d’invitation.
- Les photos ne sont pas incluses dans le JSON du tournoi ni dans les sauvegardes de résultat ; elles sont stockées comme objets indépendants pour préserver les performances.
- Les photos R2 ne sont pas automatiquement supprimées lorsqu’un tournoi publié entier est supprimé : une politique de purge différée peut être ajoutée ultérieurement.
- Le moteur OCR nécessite une connexion au premier chargement et sa qualité sur écriture manuscrite dépend de la lisibilité de l’image.
- Pas de déploiement, tests de téléphone réel ou build complet effectués dans ce patch.
