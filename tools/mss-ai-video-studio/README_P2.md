# MSS AI VIDEO STUDIO — P2

Base exacte : `Darts-Counter-V7(10).zip`. Le moteur Python P1 et son interface de bureau sont déjà présents dans cette base et restent inchangés. P2 branche le studio vidéo sur le serveur local MSS AI CONTROL V29 (port 4184) et la bibliothèque Graphic Designer V2.

## Installation Windows

1. Extraire le ZIP P2 **à la racine du projet actuel**, en conservant les chemins. Accepter le remplacement de `tools/mss-ai-control-dev-agent-ui-v15.mjs` (seul fichier existant modifié).
2. Fermer l'ancienne console MSS AI CONTROL si elle tourne encore. Aucune réinstallation de l'application, de Git ou de Cloudflare.
3. Vérifier Node.js, Python 3.10+ et FFmpeg dans PATH (`node --version`, `py -3 --version`, `ffmpeg -version`). Le serveur choisit `py -3` ou `python` sur Windows, `python3` ou `python` sur Linux. Si nécessaire définir `MSS_VIDEO_PYTHON` avec le chemin absolu de l'exécutable Python, sans arguments.
4. Double-cliquer sur `MSS_AI_VIDEO_STUDIO_OUVRIR.cmd` (ou utiliser le raccourci MSS AI CONTROL habituel), puis cliquer sur la nouvelle carte MSS AI VIDEO STUDIO. L'adresse directe, lorsque le serveur est prêt, est `http://127.0.0.1:4184/video/`.
5. Choisir la langue, ajouter les affiches, régler les durées, choisir le format et exporter. Le bouton Diagnostic indique les dépendances disponibles.

## Fonctionnement

- 66 affiches de 22 langues provenant de la bibliothèque existante, sans copie dans le ZIP et sans traduction automatique.
- Validation du SHA-256 et de la qualification Graphic Designer ; une affiche rejetée est bloquée, une affiche non encore approuvée ne sert qu'à un brouillon non publié. Une affiche modifiée depuis sa sélection exige une actualisation.
- 1 à 12 scènes, de 1 à 30 secondes chacune, maximum 120 secondes au total. Ordre ajustable. Trois formats H.264 MP4 : 1080 × 1920, 1920 × 1080, 1080 × 1080. Conservation du visuel entier avec marges si nécessaire.
- Les exports sont effectués localement en séquence, un seul à la fois par serveur. La console reste ouverte jusqu'à la fin du rendu. Aucun compte IA, aucune API, aucune facturation de crédits et aucune publication automatique.
- Projets, copies exactes des images, MP4 et journal sont stockés **hors du dépôt**, dans le dossier voisin `MSS_AI_CONTROL_REPORTS/VIDEO_STUDIO/<id>` ; l'historique montre les 30 derniers projets. Le statut READY signifie seulement que le MP4 a été produit, pas qu'il est validé pour diffusion. Si le serveur est arrêté pendant le rendu, l'historique le signale comme interrompu au redémarrage.
- Lecture locale et téléchargement MP4. L'accès est limité au serveur loopback et aux identifiants aléatoires de rendu ; ne pas exposer ce serveur sur Internet.
- Montage web P2 silencieux, avec coupes simples ; pour importer d'autres fichiers, ajouter une légende ou de la musique, conserver le lanceur P1 `tools/mss-ai-video-studio/LANCER_STUDIO.bat`. Animation, voix, musique web, import personnalisé et intégration des robots de diffusion restent à développer. Aucune modification du Social Publisher existant.

## Vérification

Depuis la racine :

```sh
node tools/test-mss-ai-video-studio-p2.mjs
```

Le test utilise les affiches existantes et un dossier temporaire, sans réseaux sociaux ni API. Il vérifie les 66 entrées et 22 langues, le jeton, l'origine, la validation des paramètres, le refus d'un rendu simultané, la production réelle H.264 des trois formats, les durées et dimensions via ffprobe, la lecture partielle et le téléchargement. FFmpeg et ffprobe doivent être installés pour lancer le test complet. Le serveur réel V29 a aussi été démarré et ses routes `/api/health`, `/` et `/video/` vérifiées sur Linux. Le rendu visuel interactif dans un navigateur et le lancement Windows restent à vérifier sur la machine cible.
