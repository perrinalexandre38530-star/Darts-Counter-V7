# MSS Music / Topnav P4.3 — référence V7(99)
 
Patch à extraire à la racine du projet (le dossier contenant package.json).
Le ZIP ne contient que les fichiers modifiés et ajoutés. Aucun fichier de
données ni aucun réglage utilisateur n'est à supprimer.

## Changements
- Icône de réglage du volume immédiatement après le son général dans la Topnav,
  ouvrant un petit panneau flottant (sans ouvrir le centre de contrôle).
- Même réglage dans le centre de contrôle : navigationVolume persiste pour
  la musique MSS ; le volume de YouTube intégré, Plex et Bandcamp reste géré
  par le lecteur de session existant. Le mute général reste indépendant.
- Détection native / extension / secours navigateur : le niveau du lecteur
  externe ne peut pas être piloté par cette interface. Le panneau indique
  qu'il faut régler le volume sur l'appareil ou son lecteur ; le curseur MSS
  reste réservé à l'ambiance locale.
- Médaillon du logo officiel existant et artiste MSS, titre venant de
  l'événement playing de la playlist locale ; effacé à la pause, à la fin,
  ou en cas d'erreur, récupéré lors de la reprise du même titre.
- CSS mobile / PC : quatre boutons à droite, sans augmenter la hauteur de
  la barre. Centre musical toujours indépendant des commandes.
- Protection HMR Topnav (évite les réutilisations de hooks d'un ancien rendu).
- Le module PC 0.3.2 présent en V99, ses autorisations, les intégrations
  Android/Windows et les règles de priorité audio restent inchangés.

## Vérification
Dans un projet de développement, arrête puis relance Vite si le serveur
tournait déjà lors de l'extraction, et recharge la page.
1. Lance la playlist MSS (son actif). Vérifie le médaillon officiel, MSS et le
   titre ; change de morceau et change de menu.
2. Appuie sur l'icône volume dans la Topnav : modifie le niveau, puis ouvre
   le centre de contrôle. Le niveau MSS doit être identique et rester mémorisé
   après rechargement. Le mute général ON/OFF reste opérationnel.
3. Vérifie que le panneau se ferme au toucher en dehors, par Échap, en
   changeant de menu ou en ouvrant le centre de contrôle.
4. Si un lecteur intégré est actif, vérifie le changement de volume en live ;
   si une autre application est détectée, règle son volume sur cette application.
5. Contrôle le rendu sur Android réel et PC (portrait/paysage). En jeu, la
   barre reste rétractable selon les règles existantes.

Tests exécutés :
- node tools/test-music-topnav-p43-v99.mjs (callbacks simulés + contrats)
- node tools/guard-mss-music-player.mjs
- node tools/test-music-pc-v92.mjs (extension simulée)
- node tools/test-mss-music-dock-p11.mjs
- node tools/test-navigation-music-route-contract-v1.mjs

Limites : pas de build/typecheck complet ni essai sur appareil physique.
L'installation des dépendances npm n'était pas disponible dans cet environnement.
Les anciens tests P1/P14 de Topnav contiennent déjà des assertions obsolètes
sur V99. Aucun changement de publication d'extension ni nouveau binaire natif.
