# MSS GLOBAL TOPNAV P4.1 — Lecteur contenu dans le header

Patch cumulatif P4 + P4.1, base `Darts-Counter-V7(20261214-150355).zip`. Peut être intégré directement ou par-dessus P4.

- Calcul strict dans le rectangle visible du header, marges de 4 px et protection des commandes. Aucun débordement sous le ticker et aucune augmentation de sa hauteur.
- Si le header permet un lecteur officiel : dock de 208 × 234 px, iframe de 200 × 200 px et deux boutons de 24 px.
- Si le header est plus petit : miniature cliquable, 104 × 59 px maximum, réductible en fonction de la place disponible. Le visuel utilise la pochette disponible ou le logo YouTube. Cette miniature n'est pas une vidéo : l'iframe est suspendue et démontée conformément au garde existant ; ouvrir le centre de contrôle pour relancer la lecture. Le titre reste dans la topnav. Si aucun espace libre n'est disponible, la miniature n'apparaît pas.
- Raison : https://developers.google.com/youtube/terms/required-minimum-functionality impose une fenêtre d'affichage du lecteur intégré de 200 × 200 px minimum. Pas de réduction CSS sous ce minimum ni de lecteur invisible.
- Le centre de contrôle et le choix Android natif restent utilisables. Sur Android natif, utiliser Music Connect et l'application officielle YouTube Music pour écouter sans lecteur intégré, sous réserve de compatibilité et des conditions de lecture en arrière-plan du service. Aucun changement dans les comptes, OAuth, sauvegardes, Plexamp, Android ou wrangler.

## Intégration
Décompresser les fichiers à la racine du projet et lancer `npm run build`. Fingerprint : `MSS_GLOBAL_TOPNAV_P41_HEADER_FIT`.

## Contrôles effectués
- `node tools/guard-mss-music-player.mjs` : OK.
- `node --experimental-strip-types tools/test-mss-music-topnav-p2.mjs` : OK.
- `node --experimental-strip-types tools/test-youtube-header-dock-p4.mjs` : OK, 1476 combinaisons de tailles plus cas ciblés.
- Transpilation syntaxique des cinq fichiers TS/TSX : OK.
- Maquette DOM/CSS sous Chromium avec iframe factice : 208 × 234 px, iframe 200 × 200 px, miniature 104 × 59 px.
- Compilation Vite complète, OAuth, lecture YouTube réelle, APK et vérification sur tous les menus non testés (pas de dépendances locales ni session utilisateur).
