# MSS AI VIDEO STUDIO — P3 : animations et transitions locales

Base exacte : `Darts-Counter-V7(11).zip` (P1 et P2 déjà intégrés). Extraire le patch à la racine du projet en conservant les chemins. Remplacer les trois fichiers existants du studio uniquement. Fermer puis relancer la console MSS AI CONTROL avec `MSS_AI_VIDEO_STUDIO_OUVRIR.cmd` ; ouvrir la carte vidéo ou `http://127.0.0.1:4184/video/`. Aucun déploiement Cloudflare, aucun abonnement. Python 3.10+ et FFmpeg (libx264, zoompan, xfade) doivent être accessibles ; ffprobe est nécessaire aux tests. L'interface de bureau P1 et ses anciens projets restent utilisables.

## Utilisation

1. Choisir la langue et ajouter les affiches existantes (1 à 12).
2. Appliquer Sobre (fixe/coupe), Dynamique (mouvements alternés/fondu enchaîné) ou Premium MSS (mouvements alternés/fondu doré/logo au début et à la fin). Les modèles peuvent être choisis avant ou après l'ajout des affiches. Chaque réglage est modifiable indépendamment.
3. Choisir pour chaque scène une durée (1 à 30 s) et un mouvement : fixe, zoom avant, zoom arrière, travelling gauche/droite/haut. Les mouvements utilisent une courbe d'accélération/décélération et une marge de sécurité ; aucune affiche n'est recadrée. La réduction temporaire de taille des textes et QR est inhérente à l'animation. Utiliser Fixe si la lisibilité est prioritaire.
4. Choisir la transition globale : coupe, fondu noir, fondu doré ou fondu enchaîné. Le fondu noir/doré passe par une couleur intermédiaire sans réduire la durée. L'enchaîné superpose exactement 12 images (0,4 s) par jonction, avec calcul de la durée réelle à 30 i/s. Les durées saisies sont arrondies à l'image la plus proche. La durée brute maximale est 120 s, logos compris.
5. Ajouter si souhaité une intro et/ou outro de 2 s avec le logo `art/mss.jpg` déjà utilisé par Graphic Designer (animation de zoom 2D ; pas de reconstruction 3D). Le fichier source est copié dans le projet et son SHA-256 journalisé. Aucune affiche n'est générée ou modifiée.
6. Exporter le MP4, attendre que le statut READY apparaisse et visionner le résultat. READY ne vaut pas validation de diffusion. La publication automatique reste désactivée. Les médias et les projets demeurent dans `MSS_AI_CONTROL_REPORTS/VIDEO_STUDIO` hors du dépôt.

## Contrat API local

POST `/video/render` : mêmes protections P2 (jeton, origine, confirmation, validation des affiches par SHA, blocage des affiches rejetées). Paramètres optionnels `transition` (`cut`, `fade_black`, `fade_gold`, `dissolve`), `intro` et `outro` (booléens), `motion` par scène (`static`, `zoom_in`, `zoom_out`, `pan_left`, `pan_right`, `pan_up`). Les clients P2 sans ces champs continuent à produire des coupes fixes. Exemple de projet JSON local Python :

```json
{"format":"9:16","transition":"dissolve","scenes":[{"image":"a.png","seconds":3,"motion":"zoom_in"},{"image":"b.png","seconds":3,"motion":"pan_left"}]}
```

Les champs historiques `caption`, `music`, `music_volume`, `font` du moteur Python P1 restent supportés. Le studio web n'expose pas encore le son ni les légendes personnalisées.

## Tests

Depuis la racine du projet :

```
node tools/test-mss-ai-video-studio-p2.mjs
node tools/test-mss-ai-video-studio-p3.mjs
```

Tests exécutés sous Linux avec FFmpeg 7.1.5 et Node 22 : non-régression P2 (66 affiches, 22 langues, contrôle d'accès, trois formats, téléchargement) ; P3 (six mouvements, quatre types de transition avec P2, trois formats, logo début/fin, refus des valeurs invalides, durées et nombre d'images exacts via ffprobe). Les tests HTTP vérifient également la syntaxe du script de la page, mais pas les interactions réelles dans un navigateur. Les exports longs et le lancement Windows doivent être vérifiés sur la machine cible. Les fondus enchaînés peuvent demander davantage de RAM et de CPU, en particulier avec de nombreuses scènes Full HD. En cas de manque de ressources, utiliser les fondus noir/doré ou réduire le nombre de scènes.

## Suite

P3 livre les animations 2D, transitions et modèles de montage. Particules, titrages animés, logo 3D, animation générative d'Awena, audio web et moteurs IA locaux restent à réaliser. Aucune intégration Runway ni API payante.
