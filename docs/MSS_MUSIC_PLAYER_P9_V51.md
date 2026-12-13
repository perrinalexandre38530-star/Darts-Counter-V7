# MSS Music P9 — interface compacte et lecteur Plex / YouTube

Base : Darts-Counter-V7(51).zip. Cumulatif avec P8 (Spotify retiré), car les fichiers de la V51 correspondaient aux versions antérieures à P8. Aucun identifiant OAuth nouveau, aucune activation Deezer ou TIDAL, aucun changement de la vérification HF4. Les seules modifications serveur sont celles du retrait Spotify déjà prévu par P8.

## Installation
Décompresser l'archive à la racine du projet en écrasant les fichiers correspondants. Conserver les secrets Cloudflare, les identifiants Google et les réglages existants. Exécuter `npm run build`, déployer la version et actualiser la page. Pour le test ciblé : `node --experimental-strip-types tools/test-mss-music-player-p9.mjs` (Node 22.16+).

## Réglages
Audio : contrôle général compact, quatre onglets (Comptes, Ambiance, Bruitages, Intro), choix d'une seule plateforme. Les playlists, options du compte et détails légaux sont repliables. Les réglages de volume, de jeu, de démarrage et le retour aux valeurs par défaut restent disponibles.

## Compétitions
Le bouton musique garde son emplacement existant. Le panneau peut être réduit (−), agrandi (⤢), arrêté (■). Le lecteur n'est plus démonté lors de la seule réduction du panneau. En Plex, le mini-lecteur conserve la lecture et les commandes; en YouTube, le lecteur officiel demeure visible (au minimum 200 × 200). Le lecteur YouTube est retiré quand il n'est plus suffisamment visible ou quand l'onglet n'est plus visible; il ne joue pas en arrière-plan invisible. Un changement de compte, une perte d'autorisation, une sortie de la zone de compétition ou une coupure globale du son interrompent le lecteur externe. La généralisation à toutes les pages MSS est un chantier ultérieur, non inclus dans P9.

Le lecteur Plex utilise des métadonnées de piste, pochette d'album et portrait d'artiste si présents dans la bibliothèque; la file d'attente est paginée, avec commandes précédent / suivant / pause, progression et durée. Le bandeau existant MSS est utilisé au changement de piste Plex et, si les métadonnées et le lecteur officiel le permettent, YouTube. YouTube conserve ses contrôles natifs; sa file est récupérée par la Data API avec le scope existant. Le nom de chaîne vidéo n'est pas nécessairement le nom réel du groupe. Les contenus non intégrables restent soumis aux restrictions YouTube.

## Plex — compatibilité
Lecture directe lorsque possible. Type MIME explicite pour les fichiers génériques dont le conteneur est connu. Demande de transcodage MP3 à 192 kbit/s au serveur Plex si codec non pris en charge, échec de récupération directe ou erreur de décodage. Aucun envoi de fichiers à un tiers : requêtes HTTPS vers le serveur Plex découvert, token limité au serveur dans les en-têtes (pas dans les URL), validation des chemins, limites de taille des blobs (audio 64 Mio; image 8 Mio), révocation des URLs temporaires. La conversion nécessite que le serveur Plex puisse répondre à la demande de transcodage HTTP; aucun contournement si le serveur refuse. Les fichiers encore incompatibles peuvent être sautés manuellement avec Suivant. Le temps de chargement peut dépendre de la taille et de la capacité du serveur.

## Tests réalisés
15 scripts de test ciblés ont réussi : P1/P2, P3/P4 (contrat de cycle de vie mis à jour), P5, P6, HF2, HF4, config hotfix, P8, account connection, Plex Home, TIDAL, Plex account, navigation route, P9 et P38 (contrats audio actualisés; vérifications profils conservées). Le test P9 vérifie par simulation les métadonnées Plex, les chemins d'images, les requêtes de transcodage et l'isolement des comptes, et les métadonnées YouTube. Les vérifications d'interface sont des contrats de source et de syntaxe, pas des essais de navigateur.

Non vérifié : build Vite complet (dépendances non installées dans l'environnement de travail), rendu réel sur les appareils, continuité réelle de lecture et transcodage sur le serveur Plex utilisateur. Pour valider : ouvrir Audio, sélectionner Plex, ouvrir une playlist dans un tournoi, lancer une piste, réduire puis agrandir sans coupure, tester suivant et une piste auparavant incompatible; refaire avec YouTube en gardant son lecteur à l'écran. Vérifier également l'arrêt explicite, le changement de compte et les commandes audio globales.
