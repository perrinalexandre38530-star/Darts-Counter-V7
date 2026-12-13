# MSS Music P12 — V59 + P11.1

## Installation
Copier les fichiers à la racine du projet V59 (cumulatif avec P11.1). Aucun changement de wrangler.toml, des identifiants OAuth ou des données de profils/historique. Puis `npm run build` et `node tools/verify-mss-music-build.mjs`. Le repère du lecteur agrandi est `MSS Music · P12`.

## Priorité du fond sonore continu
Le réglage `navigationMusicEnabled` ne doit pas servir de condition pour monter un lecteur externe. Toute sélection externe valide impose maintenant `false` pour ce réglage, également lors de l'acquisition du focus externe et au démarrage effectif d'une piste. La coupure arrête l'élément Audio de navigation, le met en sourdine, ramène son volume à zéro et annule les reprises en cours. Les bruitages, les voix, le volume enregistré et le master restent indépendants. La préférence de fond sonore est écrite dans le stockage existant, ce qui propage la coupure aux autres onglets du même domaine. Aucune synchronisation de session musicale entre domaines. Pour réactiver le fond sonore, sélectionner MSS ou réactiver Fond musical dans Réglages > Audio > Ambiance. L'arrêt d'une playlist externe ne réactive pas automatiquement l'ambiance.

## Interface et comptes
Panneau agrandi centré, disposition en deux colonnes lorsque l'espace le permet. Playlists Plex en grille avec pochettes obtenues du serveur Plex par requêtes autorisées, YouTube en liste avec miniatures et nombre de titres lorsque disponible. Bouton de déconnexion immédiat. Le dernier compte est mémorisé par profil sur cet appareil, pendant au maximum 30 jours : uniquement le nom affiché, le fournisseur et la date. Aucun mot de passe, token OAuth ou identifiant de playlist n'est persisté. Après expiration/rechargement une nouvelle autorisation peut être nécessaire : il ne s'agit pas d'une session persistante. Le lecteur YouTube reste visible avec une surface de 200 × 200 pixels CSS au minimum. Les marges et commandes sont compactées ; Plex peut être plus petit.

## Vérification
`node --experimental-strip-types tools/test-mss-music-p12.mjs` : deux sessions simulées, coupure du fond musical, préservation du master/bruitages, réactivation explicite, mémoire de compte isolée, contrats CSS.
Les tests P9, Plex Home V2, P10, P11, P11.1 (adapté au manifeste réel), P7-HF4, P1/P2, P3/P4, retrait Spotify, TIDAL V1 et navigation ont également passé dans l'environnement de travail. Transpilation des 7 sources TS/TSX modifiées sans diagnostic d'erreur. Pas de build Vite complet ni de test audio sur les comptes réels dans cet environnement.

## Test utilisateur
1. Activer Fond musical MSS et attendre une piste d'ambiance.
2. Ouvrir un tournoi, choisir une playlist Plex, lancer un morceau. L'ambiance doit s'arrêter, le morceau externe doit continuer. Réduire, changer de titre et tester pause/reprise.
3. Revenir à MSS pour réactiver le fond musical. Répéter avec YouTube, y compris si un autre onglet MSS du même domaine joue.
4. Fermer puis rouvrir le lecteur, vérifier le panneau agrandi centré, les playlists et la déconnexion manuelle. Recharger la page : vérifier le dernier compte affiché et reconnecter si nécessaire.

Les activations TIDAL/Deezer/Qobuz/Bandcamp ne font pas partie de cette livraison. Ne pas ouvrir de compte professionnel ni activer un accès public non approuvé.
