# MSS Music P14 — V62 + P13 cumulatif

Appliquer à la racine du projet. Ce ZIP contient les fichiers créés/modifiés uniquement, par rapport à Darts-Counter-V7(62).zip. Il reprend le garde-fou et les corrections P13. Aucun changement de wrangler.toml, des identifiants OAuth YouTube, des sauvegardes ni de la synchronisation.

## Comportement
- Téléphone portrait/paysage : bouton musical en flux dans le header tournoi, avec portrait artiste si disponible, sinon pochette, puis artiste et titre. Aucun panneau réduit flottant. Tap sur le bouton pour ouvrir le panneau centré. Les longues chaînes sont tronquées, pas le titre du tournoi.
- Ordinateur paysage avec souris : lecteur réduit réservé dans le header tournoi. Le vrai lecteur est dans un portail stable au niveau du body; l'emplacement dans le header ne contient qu'un espace réservé et le bouton compact selon l'état.
- Les autres menus utilisent un emplacement dans PageHeader quand disponible, sinon une petite ligne commune en haut du contenu. P14 ne modifie pas les écrans PLAY ni les routes publiques/authentification. Aucun lecteur en mode Kids.
- Plex : la réduction masque l'interface mais conserve le composant audio; changer de menu n'efface plus playerEngaged. Le changement de compte, d'autorisation, de source, l'arrêt explicite ou la sortie vers PLAY détruit la session de lecture. Le fond sonore MSS reste désactivé tant que non réactivé manuellement (P12/P13).
- YouTube : le lecteur officiel demeure visible au format minimal de 200 × 200 sur PC. Sur mobile ou hors tournoi, la réduction supprime l'iframe et stoppe la lecture, tout en conservant le titre dans la session de l'interface. À la réouverture, le lecteur tente de retrouver la piste et la position via cuePlaylist, sans autoplay forcé; l'utilisateur appuie sur lecture. Si les métadonnées/JS API sont indisponibles, la reprise exacte n'est pas garantie. Les miniatures de chaînes sont récupérées par lots avec l'autorisation readonly existante; aucun nouveau scope. Une chaîne YouTube n'est pas toujours l'artiste réel.
- TIDAL : retiré du registre des fournisseurs, des routes de configuration, des connexions et des anciennes préférences. Les anciens types/variables de compatibilité peuvent rester; les flags Cloudflare sont ignorés même s'ils sont activés. Les secrets ne sont pas modifiés. Deezer reste en attente; Spotify reste absent. Aucun nouvel accès professionnel.

## Vérification
`npm run build` puis `node tools/verify-mss-music-build.mjs`. Marqueur attendu : MSS_MUSIC_DOCK_P14_V62 / P14.
`node --experimental-strip-types tools/test-mss-music-p14.mjs` et `node --experimental-strip-types tools/test-music-tidal-v1.mjs`.
Tester sur téléphone portrait/paysage : Plex en lecture, réduire, changer de menu, revenir, réouvrir, arrêter. YouTube : réduire et vérifier que la vidéo s'arrête puis réouvrir. Vérifier bruitages, Awena et absence de fond MSS en parallèle. Vérifier l'écran de réglages et l'absence de TIDAL.

Les tests ciblés et une simulation Chromium de la disposition CSS à 360×740, 393×852, 740×360, 852×393 et 1280×720 ont été exécutés. Le build complet et les connexions réelles ne sont pas exécutés dans cet environnement.
