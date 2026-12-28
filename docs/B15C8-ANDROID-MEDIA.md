# B15C8 — Android / Content Packs

Depuis la racine du projet, extraire le patch puis publier AVANT le push web (les 13 pistes de navigation supplémentaires deviennent distantes aussi sur le web). Les deux pistes locales de secours restent embarquées.

```powershell
npm run content-packs:b15c8:upload
npm run content-packs:b15c8:verify
npm run build
npm run android:strip-content-packs
npm run android:optimize-local-media
npm run android:media-budget
```

Ne pas poursuivre si une commande échoue. Le script de strip vérifie chaque fichier distant par SHA-256 avant de retirer les nouveaux médias du dist Android. Les PDF restent locaux. Les sources ne sont jamais supprimées. Les packs sont installables via Réglages / Content Packs; première utilisation non mise en cache nécessite Internet. Les visuels publics restent locaux sur le web. Les médias doivent être autorisés à la diffusion publique avant upload (notamment les chants).

Après budget OK, `npm run android:play:aab` reconstruit et vérifie le budget. La taille finale AAB et le test Android restent nécessaires. Le rapport précédent suggère un gain d'environ 74 MiB, mais le build propre peut différer. Ne pas augmenter le seuil 200 MiB.

Ne pas committer `.mss-content-packs-build/` ni `dist/`. Le manifeste B15C8 est lié aux fichiers source exacts du ZIP de référence; si un fichier change, il faut régénérer le manifeste/catalogue et publier une nouvelle version.
