# MSS AI VIDEO STUDIO — P6.6 · Post-production locale

Base : Darts-Counter-V7(28). P6.5 conservé. Aucun appel réseau dans le traitement.

## Utilisation
Arrêter proprement MSS AI CONTROL (CTRL+C après les rendus), appliquer le ZIP à la racine, relancer `MSS_AI_VIDEO_STUDIO_OUVRIR.cmd`. Dans http://127.0.0.1:4184/video/, ajouter un plan généré (Wan, Animate, LivePortrait, LTX ou Blender), ouvrir POST-PRODUCTION PREMIUM et sélectionner les traitements. Cliquer Diagnostic après avoir configuré les moteurs et redémarré le serveur. Les trois traitements sont facultatifs, désactivés par défaut. Les anciens projets ne changent pas. La colorimétrie seule nécessite uniquement FFmpeg et FFprobe.

- RIFE : conversion neuronale d'un plan généré sous 30 FPS vers 30 FPS. Si la source est déjà à 30 FPS ou plus, aucune interpolation RIFE ; l'export reste à 30 FPS. Pas d'interpolation à travers les coupes.
- Real-ESRGAN : modèle `realesr-animevideov3`, 2× en largeur et hauteur, adapté aux visuels animés. Source limitée à 1280 px côté long. Le MP4 final conserve son format Full HD (pas d'export 4K à cette étape). Un plan Studio 720×1280 peut être amélioré à 1440×2560 puis ramené au format final.
- Colorimétrie : Originale, Cinéma, Douce. Corrections modestes, avant titrage. Les affiches, logos statiques, QR codes, clips importés, bandes audio et fondus restent dans le pipeline normal.
- Les sources générées et leurs versions `post-N.mp4` sont conservées dans le dossier du rendu ; les PNG temporaires sont supprimés à la fin ou en cas d'erreur normale. 1–10 secondes par plan ; espace disque temporaire vérifié. Les modèles, les exécutables et les pilotes ne sont pas inclus. Aucun repli silencieux si un traitement demandé échoue.

## Installation Windows (portable)
1. Télécharger une distribution Windows officielle RIFE ncnn Vulkan comprenant le modèle **rife-v4.6** (ou un modèle v4 compatible), depuis https://github.com/nihui/rife-ncnn-vulkan/releases. Décompresser dans un dossier de confiance, par exemple `C:\MSS_ENGINES\RIFE`. Conserver le dossier du modèle et ses poids avec l'exécutable.
2. Télécharger le binaire portable Real-ESRGAN NCNN Vulkan depuis https://github.com/xinntao/Real-ESRGAN/releases (distribution Windows 20220424 ou compatible). Décompresser dans `C:\MSS_ENGINES\ESRGAN`. Conserver le dossier `models` avec les fichiers `realesr-animevideov3-x2.param` et `.bin`. Voir https://github.com/xinntao/Real-ESRGAN-ncnn-vulkan pour les paramètres CLI. Installer des pilotes Vulkan compatibles. Vérifier les licences des modèles et des autres moteurs avant diffusion commerciale.
3. Dans PowerShell, à la racine du projet, adapter les chemins réels et lancer dans la même session :
```powershell
$env:MSS_RIFE_EXE = 'C:\MSS_ENGINES\RIFE\rife-ncnn-vulkan.exe'
$env:MSS_RIFE_MODEL = 'C:\MSS_ENGINES\RIFE\rife-v4.6'
$env:MSS_ESRGAN_EXE = 'C:\MSS_ENGINES\ESRGAN\realesrgan-ncnn-vulkan.exe'
$env:MSS_ESRGAN_MODELS = 'C:\MSS_ENGINES\ESRGAN\models'
cmd /c MSS_AI_VIDEO_STUDIO_OUVRIR.cmd
```
Les variables de session ne sont pas persistantes. On peut les définir dans les variables d'environnement Windows pour les futurs démarrages, ou mettre les exécutables dans PATH avec leurs dossiers modèles adjacents. La détection confirme la présence des fichiers, pas leur bon fonctionnement GPU. Aucun téléchargement automatique ni exécution d'installateur.

## Test et limitations
`node tools/test-mss-ai-video-studio-p6-6.mjs`
`python tools/test-mss-ai-video-studio-post.py`
Les tests réalisent le traitement colorimétrique, le décodage/encodage MP4 et vérifient les durées ; les CLI NCNN et LTX sont simulées, donc ni les gains de qualité ni l'absence d'artefacts neuronaux ne sont démontrés. L'amélioration image par image peut produire du scintillement ; vérifier les visages, les mains et les détails sportifs. Pas de restauration faciale, pas de 60 FPS ni d'harmonisation automatique entre plans dans cette étape. Tester les moteurs sur de courts plans avant toute production longue. Le diagnostic matériel et l'installation centralisée complète restent à faire.
