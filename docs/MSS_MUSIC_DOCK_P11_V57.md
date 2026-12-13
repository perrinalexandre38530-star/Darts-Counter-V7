# MSS Music P11 — base Darts-Counter-V7(57)

Patch incrémental : extraire à la racine du projet V57, écraser les fichiers correspondants, puis `npm run build` et déployer par le processus habituel. Pas de modification Wrangler, OAuth, comptes, données, historique, ni ajout de service musical.

- Verrou audio de session acquis avant montage du lecteur externe, maintenu en pause/buffering/changement de piste/réduction. Tous les lecteurs d'ambiance MSS enregistrés (navigation + aperçu réglages) sont mis en sourdine et en pause ; les reprises différées sont bloquées. Les effets et Awena restent indépendants. Stop ne sélectionne pas automatiquement la musique MSS ; pour la relancer, choisir MSS dans le lecteur.
- Note musicale intégrée aux commandes du bloc dès qu'il est affiché ; plus de titre MUSIQUE ni de bouton redondant. Boutons SVG style bottomnav. Quand un compte est connecté mais que le bloc est fermé, raccourci carré.
- Volume externe indépendant de l'ambiance et du son global : slider et mute local pour Plex et YouTube, conservés pendant la session du composant. YouTube via IFrame API, Plex via HTMLAudioElement. Les contrôles natifs YouTube restent disponibles.
- Bureau horizontal : commandes YouTube à droite, vidéo visible de 200 px de haut (minimum officiel 200 x 200), aucun recouvrement ni réduction artificielle du lecteur. Métadonnées natives et bandeau de changement de titre conservés ; la ligne redondante disparaît en mode dock. Les autres orientations gardent les commandes en rangée.

## Vérification
- Tests P11 (arbitrage exécuté sur lecteurs simulés et contrats), P10 (syntaxe et contrats), P9 (mocks Plex/YouTube), HF4 (mocks serveur), Plex Home V2, navigation routes V1 : réussis.
- Chromium : fixture HTML/CSS de la structure du header, 1024x600, 1280x720, 1600x900 ; vidéo 226x200, dock 214 px, header 226 px, sans chevauchement. Ce n'est pas un test E2E de l'application.
- L'ancien test Android auth/audio V47 échoue sur le contrôle de réutilisation de la session NAS ; le fichier d'auth concerné n'a pas été modifié. Build Vite complet et lecture avec comptes réels non exécutés.
- Verrou limité à la page MSS ; un autre onglet ou PWA déjà ouvert sur une ancienne version peut continuer sa propre musique. Fermer les autres instances pour tester.

## Recette sur MSS
1. Ouvrir un tournoi, ambiance MSS audible. Lancer une piste Plex : l'ambiance doit se taire, y compris au titre suivant. Réduire/agrandir, couper et rétablir le son, déplacer le volume ; la piste doit rester en cours (sauf stop explicite).
2. Refaire avec YouTube, vérifier la vidéo visible, le bandeau de titre, et le volume. Ne pas attendre un dock vidéo inférieur à 200 px de haut.
3. Stop, sélectionner MSS : ambiance à nouveau disponible. Vérifier bruitages et voix Awena.
