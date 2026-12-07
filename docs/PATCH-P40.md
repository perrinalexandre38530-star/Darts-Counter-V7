# P40 — V7(78)

Appliquer à la racine du projet. Administration > Tirages & classement > Consolante : « Nettoyer les exempts — conserver les scores ». Faire une sauvegarde avant modification. Cette opération supprime exclusivement les passages automatiques terminés sans score réel ni session ; elle vérifie les liens et conserve les indices de tours (donc BO/chrono), les IDs et historiques des rencontres disputées. Elle ne modifie pas les admissions déjà jouées et refuse les dépendances ambiguës. Si neuf joueurs ont effectivement joué, aucune conversion fictive en huit n'est effectuée. Petite finale non jouée liée à des exemptions : réaffectation aux deux vraies demi-finales si identifiables.

La consolante peut être convertie en ligue aller simple ou aller/retour avant tout résultat réel. Le moteur actuel reste limité aux phases existantes ; les nouvelles poules de classement multiples et deux ligues simultanées après qualification ne sont pas incluses.

## OAuth web (pas de secret dans Vite)
- Google Cloud : activer YouTube Data API v3, créer un client OAuth Web, autoriser l'origine HTTPS exacte de MSS, configurer `VITE_MUSIC_YOUTUBE_CLIENT_ID` dans les variables du build. Autoriser les comptes de test si nécessaire.
- Spotify : créer une application et configurer `VITE_MUSIC_SPOTIFY_CLIENT_ID`, enregistrer l'URL HTTPS exacte `https://<domaine>/music-oauth.html` comme redirect URI. Autoriser les comptes selon le mode de l'application. PKCE + state aléatoire ; aucun secret client ni jeton persistant. Le panneau liste les playlists en lecture seule et sauvegarde uniquement le lien choisi. Le bouton de déconnexion vide la liste locale, ne révoque pas l'autorisation chez le fournisseur.
- Deezer : lien de partage seulement, faute d'accès API approuvé.
- OAuth Web non validé en conditions réelles ; Android natif non couvert. Les lecteurs intégrés gardent leurs propres restrictions (notamment playlists privées et durée de lecture). Les API de liste ne garantissent pas la lecture intégrale.

Tests : `node tools/test-competition-consolation-p40.cjs`, P37, P39. Build Vite complet non vérifié.
