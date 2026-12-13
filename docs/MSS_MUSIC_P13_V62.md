# P13 — restauration P12 et garde anti-régression (V62)

La comparaison du ZIP V62 avec P12 indique 14/15 fichiers identiques. Seul `src/components/NavigationBackgroundMusic.tsx` est revenu exactement au comportement P11.1 sur les points corrigés : le lecteur externe dépend à nouveau de `navigationMusicEnabled`, le helper de suspension n'est plus appelé, et le panneau n'a plus les classes de la grille P12. Le P13 restaure ce composant depuis P12, sans écraser d'autres changements V62, et porte son marqueur à P13.

## Installation
Copier les fichiers du ZIP à la racine du projet V62. `npm run build` puis `node tools/verify-mss-music-build.mjs`. Le contrôle ajouté au prebuild refuse l'ancien composant avant la compilation. Après déploiement, vérifier le repère `MSS Music · P13` dans le panneau agrandi. Le vérificateur de bundle accepte aussi l'origine publiée en argument.

## Test réel
Activer le fond musical MSS, ouvrir un tournoi, choisir une playlist Plex puis lancer une piste. Seule la piste Plex doit rester audible. Vérifier pause, changement de titre, réduction et arrêt. Revenir explicitement à MSS pour relancer l'ambiance. Refaire le test avec YouTube et deux onglets du même domaine. Ne pas effacer les données navigateur. La lecture persistante entre toutes les pages de MSS n'est pas ajoutée dans P13.

## Plateformes
TIDAL : aucune activation sans autorisation écrite spécifique pour jeux et intégration multiservices. https://developer.tidal.com/documentation/guidelines/guidelines-developer-guidelines-3_0
Deezer : nouvelles inscriptions API bloquées selon l'équipe communautaire (fin novembre 2026). https://en.deezercommunity.com/features-feedback-44/request-for-permission-to-use-the-deezer-api-for-a-commercial-web-application-83619?postid=269448
Qobuz : demande d'accès via api@qobuz.com, pas d'éligibilité indépendante confirmée. https://www.qobuz.com/gb-en/page/annonceurs-partenariats
Bandcamp : API Subsonic en bêta ouverte annoncée le 16 juillet 2026 pour les collections achetées. Identifiants dédiés générés dans Fan Settings. Compatibilité CORS, lecture et authentification navigateur MSS à valider avant activation. https://blog.bandcamp.com/2026/07/16/discover-improvements-and-subsonic-implementation/

## Contrôles
8 contrôles réussis : guard, P11.1, P12, P11, YouTube HF4, Plex Home V2, P10 (syntaxe TSX), navigation. Le guard rejette aussi le fichier V62 d'origine dans un test négatif. Aucun build Vite complet ni test réel audio/compte. Aucun changement de wrangler.toml, OAuth, stockage, ou profil.
