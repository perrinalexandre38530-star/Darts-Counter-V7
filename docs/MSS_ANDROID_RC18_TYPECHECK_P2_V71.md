# RC18 — Typecheck P2 V71

Patch partiel, versionCode 19 conservé. Ne modifie ni baseline ni signature.

1. Extraire à la racine du V71.
2. `node tools/migrate-academy-models-v71.mjs` (suppression contrôlée des anciens modèles).
3. `npm run typecheck` ; conserver le rapport complet.
4. Ne lancer `npm run android:play:aab` que si le contrôle réussit.

Les erreurs restantes hors de ces fichiers ne sont pas déclarées corrigées.
