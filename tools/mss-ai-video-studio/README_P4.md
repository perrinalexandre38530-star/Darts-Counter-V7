# MSS AI VIDEO STUDIO — P4 : Awena, présentatrice 2D

Base exacte : `Darts-Counter-V7(14).zip`. Ce ZIP de référence contient P2 mais pas P3. Les trois fichiers P2 modifiés par P3 sont identiques octet pour octet à ceux du V7(11). Ce patch cumulatif restaure P3 puis ajoute P4. Seuls neuf fichiers créés/modifiés sont fournis, aucun média existant n'est dupliqué. Aucun déploiement Cloudflare.

## Installation

Extraire à la racine du projet en conservant les chemins, accepter le remplacement de `studio.py`, `control.mjs` et `page.mjs`. Fermer puis relancer `MSS_AI_VIDEO_STUDIO_OUVRIR.cmd`. Ouvrir la carte vidéo ou http://127.0.0.1:4184/video/. Python 3.10+, FFmpeg avec libx264, zoompan, xfade et drawtext (FreeType), et une police Arial (Windows) ou DejaVu Sans (Linux) sont nécessaires au rendu Awena. FFprobe et Node sont nécessaires aux tests.

## Utilisation

- La section AWENA VIDEO STUDIO réutilise `public/awena/awena-voice-face.webp`, le portrait officiel déjà présent. Son SHA-256 est vérifié puis le fichier est copié dans le dossier du rendu, comme les affiches. Aucun chemin arbitraire transmis par le navigateur n'est accepté.
- Choisir Bienvenue MSS, Tutoriel X01, Tutoriel KILLER ou Personnalisé, puis ajouter une scène. Les modèles initiaux sont en français et modifiables. Changer le titre (32 caractères), le texte affiché (100) et le script vocal (360). Une seule ligne par champ; le moteur effectue les retours à la ligne du texte affiché.
- Réorganiser librement avec les affiches, choisir un mouvement (six modes P3), une durée et la transition. Le portrait seul est animé par mouvement de caméra; titre et texte restent fixes, dans leurs zones réservées. Les expressions et mouvements de bouche ne sont pas synthétisés.
- La scène est silencieuse. Le script vocal est préparé sous forme de `narration.json` dans le dossier de rendu et exportable par le bouton Script voix JSON dans l'historique. Il fournit des repères en images à 30 fps (début inclus, fin exclusive), tenant compte de l'intro et des fondus enchaînés; les périodes de recouvrement sont exclues des créneaux de narration. `shortSlot` signale un débit estimé supérieur à 150 mots/minute. Ce n'est pas une mesure de voix réelle.
- Les exports restent privés et non publiés. Le statut READY signifie seulement que le fichier vidéo est disponible à contrôler.

## API

`GET /video/awena` (jeton P2) renvoie l'identifiant fixe `awena/portrait`, le SHA et sa disponibilité. `GET /video/awena/portrait` fournit uniquement le portrait fixe en WebP, sur le serveur local. `POST /video/render` accepte dans les scènes l'identifiant Awena, son SHA, `seconds`, `motion`, `title`, `caption` et `script`. Les scènes d'affiches historiques sont inchangées. Les limites P3 (12 scènes, 120 s brutes) et les contrôles d'origine, jeton et confirmation sont conservés. Le plan de narration est journalisé dans le job et son JSON; aucune synthèse ni publication automatique.

## Tests exécutés sur Linux

```
node tools/test-mss-ai-video-studio-p2.mjs
node tools/test-mss-ai-video-studio-p3.mjs
node tools/test-mss-ai-video-studio-p4.mjs
```

Les trois suites ont réussi : 9 exports H.264 vérifiés, dont 3 Awena, en 1080p vertical/horizontal/carré à 30 fps; durées et images exactes; contrôle d'identité du portrait, refus des entrées invalides, intégration logo et affiche, plan de narration, vérification syntaxique du JavaScript navigateur. Le rendu vertical Awena a également été inspecté visuellement sur une image extraite. Non testés : interactions navigateur réelles, lancement Windows, rendus longs, scripts multilingues et polices complexes.

## Suite

P4 livre le socle de présentation 2D et la préparation des scripts. La voix, l'audio web, les expressions, les mouvements corporels et la synchronisation labiale effective ne sont pas encore implémentés. Les vidéos existantes `src/assets/videos/x01_awena_rules.mp4` et `killer_awena_rules.mp4` ont été identifiées mais ne sont pas encore importables dans la timeline. P5 doit ajouter une piste audio et une synthèse locale optionnelle; la synchronisation labiale pourra ensuite être évaluée sur une piste réelle. Aucun crédit Runway utilisé.
