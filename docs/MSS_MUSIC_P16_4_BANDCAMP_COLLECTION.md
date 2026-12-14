# P16.4 — Bandcamp collection
Base: Darts-Counter-V7(4) + P16.3 (déployé sur la capture).
- Authentification ping indépendante du chargement des bibliothèques.
- Collection par artistes, albums, pistes (getArtists/getArtist/getAlbum); playlists indépendantes.
- Actualisation, pagination locale, recherche et distinction liste vide / réponse manquante.
- Relais POST limité aux six opérations de lecture de métadonnées, sans modification de compte ni streaming.
- Identifiant du compte masqué dans l'interface; mot de passe toujours en mémoire uniquement.
Installation : remplacer les fichiers du ZIP, redémarrer Vite et redéployer les Pages Functions. Reconnecter Bandcamp puis consulter Collection et Playlists. Les achats numériques accessibles par Subsonic sont le périmètre, pas le catalogue public.
Tests : API/relai simulés et contrôle TypeScript des modules, navigation de session simulée. Build Vite complet et compte réel non vérifiés. Lecture audio non implémentée.
