# MSS Music Connect PC — V7 (92), version pilote 0.3.2

## Cause principale et périmètre
Android fonctionne selon le test utilisateur. Le navigateur PC n'avait pas de
module confirmé ; il ne peut pas lire directement la session d'un autre onglet.
Installer le pilote dans le même navigateur et profil que YouTube/MSS. Ce
module ne remplace ni Android ni la passerelle Windows des logiciels externes.

Les modifications portent uniquement sur le module PC et son diagnostic web :
- YouTube Music : compléter les champs Media Session manquants depuis la barre
  du lecteur, sans lire les recommandations ; YouTube classique : titre de
  la page de lecture en secours lorsque le lecteur est présent.
- Vérification explicite de la liaison navigateur -> content script injecté ->
  arrière-plan par une sonde sans métadonnées, après injection.
- Diagnostics ON : onglet absent, inaccessible, en pause, titre non fourni,
  ou morceau détecté. OFF efface le diagnostic et ne demande aucun morceau.
- Maintien des permissions existantes, des origines limitées, de la séparation
  entre Android, Windows natif et les navigateurs, et exclusion des onglets privés.
- ZIP pilote adapté dans public/music-connect/mss-music-connect-pc.zip.

## Installation
Pour tester immédiatement, extraire le ZIP autonome PC et suivre LISEZMOI.txt.
Le ZIP de patch projet contient uniquement les sources modifiées/ajoutées ;
copier les fichiers à leur chemin dans le projet pour que le téléchargement
intégré et les nouveaux diagnostics soient également à jour.
Aucune publication Chrome/Edge/Firefox ni signature n'a été effectuée.
Ne créer aucune nouvelle autorisation OAuth.

## Vérifications
`node tools/test-music-pc-v92.mjs` : réussi (simulations du service worker,
lecteur YouTube, YouTube Music, sondes, diagnostics, permissions et popup).
Syntaxe JS des scripts des deux extensions et syntaxe du hook TS vérifiées.
Les suites précédentes P24/P25 ont été adaptées au changement de version et de
sonde ; non exécutées ici par absence du paquet TypeScript. Build Vite complet
non exécuté (dépendances absentes). Un essai réel Chromium avec des pages
simulées a échoué dès le lancement (binaire Chromium manquant dans cet
environnement). Aucun test réel dans Chrome/Edge/StackBlitz ni avec un compte
YouTube. Le test utilisateur reste nécessaire.
