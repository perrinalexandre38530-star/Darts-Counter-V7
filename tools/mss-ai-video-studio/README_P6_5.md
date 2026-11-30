# MSS AI VIDEO STUDIO P6.5 — Blender Studio

Base : Darts-Counter-V7(27). P6.4 présent. Patch incrémental. Aucun déploiement Cloudflare, aucun téléchargement automatique.

## Installation Windows

1. Laisser terminer les tâches en cours puis arrêter le terminal MSS AI CONTROL (`Ctrl+C`). Extraire le patch à la racine du projet.
2. Installer Blender 4.5 LTS depuis https://www.blender.org/download/ (Blender 4.0+ détecté ; version cible 4.5). FFmpeg/FFprobe et Python restent requis.
3. Le studio recherche `blender` dans PATH et dans `Program Files\Blender Foundation\Blender *`. Pour une installation différente, définir la variable d'environnement Windows `MSS_VIDEO_BLENDER` avec le chemin complet vers `blender.exe` (sans guillemets dans la valeur). Exemple PowerShell pour la session : `$env:MSS_VIDEO_BLENDER = 'C:\Program Files\Blender Foundation\Blender 4.5\blender.exe'` puis `cmd /c MSS_AI_VIDEO_STUDIO_OUVRIR.cmd`. Adapter le chemin réel. La variable doit être héritée par le serveur.
4. Relancer `MSS_AI_VIDEO_STUDIO_OUVRIR.cmd` ; ouvrir http://127.0.0.1:4184/video/. Vérifier P6.5 et le diagnostic Blender. Pas besoin de modèles Wan ou LTX pour un plan 3D.

## Création

Bibliothèque → BLENDER · STUDIO 3D → choisir un modèle → Ajouter un plan. Régler caméra (Révélation, Orbite, Travelling), durée (1–10 s) et qualité. Essai conseillé pour le premier rendu : une seconde, 360 px côté court ; Qualité : 720 px côté court. Trois formats natifs : 360×640 / 640×360 / 360×360, ou 720×1280 / 1280×720 / 720×720. 30 FPS natifs, export final Full HD H.264 (mise à l'échelle classique). Le rendu Cycles utilise le CPU pour ne pas imposer de GPU compatible ; rendu potentiellement long, jusqu'à quatre heures par plan avant abandon. Pas de calcul de durée garanti. Le rendu peut être lancé seul ou mélangé aux affiches, aux clips et aux scènes IA. Audio par le studio existant ; pas de bande sonore automatique propre à Blender.

Modèles procéduraux (géométrie MSS créée par script) :
- Logo : l'image officielle de Graphic Designer est utilisée comme texture non redessinée, sur un support métallique 3D animé ; ce n'est pas une reconstruction vectorielle ou un logo extrudé.
- Darts : cible stylisée, ordre standard des numéros, doubles/triples rouges et verts, bull, fléchette animée jusqu'à la cible. Ce n'est pas une simulation physique ni un modèle certifié de cible.
- Podium multisports : scène de présentation stylisée, ballon et piliers lumineux animés.

Les scènes comprennent éclairage, matériaux, particules en mouvement et caméra animée. Chaque clip Blender et son journal restent dans le dossier du job ; le `.blend` est conservé avec texture officielle empaquetée et disponible depuis l'historique pour édition dans Blender. Le fichier contient les images clés et les objets, pas les images rendues. Pour refaire un rendu dans Blender, choisir un dossier de sortie ; le projet .blend indique `//frames/frame`. Les modèles sont fixes : pas encore de modeleur libre dans le navigateur, ni animation squelettique Awena. Les rendus doivent être contrôlés avant publication.

## Vérification

`node tools/test-mss-ai-video-studio-p6-5.mjs` et `python tools/test-mss-ai-video-studio-blender.py` ; régression LTX : `node tools/test-mss-ai-video-studio-p6-4.mjs`, `python tools/test-mss-ai-video-studio-ltx.py`. Le test Blender simule le processus externe et fabrique des images de test via FFmpeg : il vérifie le transport et l'encodage, mais ne valide ni bpy ni la qualité visuelle. Blender réel non disponible dans l'environnement de développement. Tester sur le PC avant usage commercial. Aucun remplacement par un diaporama si Blender échoue.

Les instructions des moteurs précédents restent disponibles dans les README P5/P6.1 à P6.4. Les modèles neuronaux ne sont pas inclus ; vérifier leurs licences avant usage commercial.
