# MSS AI VIDEO STUDIO — P6.2 : Wan 2.2 Animate (MOVE)

Base exacte : Darts-Counter-V7(18), P5/P6.1 déjà intégré. Trois fichiers modifiés (control.mjs, page.mjs, studio.py) et quatre nouveaux (animate.py, ce guide et deux tests). Aucun changement Cloudflare, aucun téléchargement de modèle automatique, aucune publication. Le moteur Wan 5B, le montage et l'audio P5 sont conservés.

## Différence avec Wan 5B

- Wan 5B : crée des mouvements à partir d'une image et d'un prompt.
- Wan Animate 14B : conditionne la génération sur l'identité Awena ET une séquence de mouvements, corps/mains + expressions extraites avec DWPose. Mode MOVE, pas remplacement de décor/personnage (Mix). Le son du clip pilote est ignoré ; la nouvelle narration passe par P5 et n'est pas synchronisée avec les lèvres.
- Le workflow local utilise LoadVideo/GetVideoComponents, DWPreprocessor (deux branches), CLIP Vision, WanAnimateToVideo, KSampler, TrimVideoLatent, VAEDecode et SaveVideo. La normalisation FFmpeg prépare le pilote à 16 FPS, sans étirement, et l'identité à la même résolution en conservant le cadrage. Pas de fallback vers un zoom 2D. Le pilotage par squelette peut être imprécis sur un personnage stylisé ; tester en premier avec un plan continu et un sujet unique clairement visible. Utiliser uniquement des vidéos dont on dispose des droits.

## Installation sur le PC de production

1. Installer / mettre à jour ComfyUI local via https://docs.comfy.org/installation/ ; le lancer sur `127.0.0.1:8188`. Ne pas exposer sur Internet. Le moteur Animate 14B est bien plus exigeant que le TI2V 5B ; vérifier GPU, VRAM, RAM et disque. Sous Windows NVIDIA : `nvidia-smi`. Aucune garantie qu'une carte de 8 Go puisse exécuter Animate 14B.
2. Suivre le guide officiel https://docs.comfy.org/tutorials/video/wan/wan2-2-animate (mode Move). Installer ces poids avec les noms exacts :
   - `models/diffusion_models/Wan2_2-Animate-14B_fp8_e4m3fn_scaled_KJ.safetensors` (variante FP8 utilisée ici).
   - `models/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors` (partagé avec Wan 5B si déjà installé).
   - `models/vae/wan_2.1_vae.safetensors` (attention, **différent** du VAE 2.2 du 5B).
   - `models/clip_vision/clip_vision_h.safetensors`.
   Les liens de téléchargement sont dans le guide officiel. Les poids ne sont pas inclus dans le ZIP. Vérifier leurs licences pour les productions commerciales.
3. Installer l'extension DWPose de confiance `comfyui_controlnet_aux` selon https://github.com/Fannovel16/comfyui_controlnet_aux (dépendances dans l'environnement Python de ComfyUI, pas celui du studio). Le graphe attend `DWPreprocessor`, `yolox_l.onnx` et `dw-ll_ucoco_384_bs5.torchscript.pt` ; les poids de pose peuvent être téléchargés par l'extension au premier usage. Vérifier la configuration et les licences ; le diagnostic MSS vérifie les options déclarées, pas la présence effective des poids DWPose ni leur précision. Le workflow MSS n'utilise pas les LoRA d'accélération du template officiel : 20 ou 30 pas de diffusion. Aucun nœud cloud requis.
4. Relancer `MSS_AI_VIDEO_STUDIO_OUVRIR.cmd` après extraction du patch à la racine du projet. Dans Diagnostic, Animate a son propre statut, indépendant du 5B et de l'audio.

## Première génération

Dans AWENA VIDEO STUDIO, ajouter une scène ; choisir **Wan Animate — transfert de mouvements**. L'identité est le plateau Awena existant (buste et mains). Choisir le clip KILLER (début 3,5 s proposé), X01, ou un MP4 du dossier `MSS_VIDEO_CLIPS` déjà configuré. Choisir 2 s et Essai pour commencer. Raccourcir la narration ou la désactiver pour les premiers tests. Exporter MP4 et suivre les journaux MSS / ComfyUI.

| Niveau | Résolution native | FPS natifs | Durée de scène |
|---|---|---|---|
| Essai | 384 × 640 | 16 | 1–5 s |
| Qualité | 432 × 768 | 16 | 1–5 s |
| Studio | 720 × 1280 | 16 | 1–5 s, GPU puissant |

Le modèle reçoit 4n+1 images (33 à 2 s), l'export final est à 30 FPS et Full HD selon le format. La conversion FPS n'est pas une interpolation neuronale. Le profil Studio ne garantit ni la qualité X01/KILLER ni la compatibilité GPU. La continuité longue, les sous-titres temporisés, la lip-sync audio et l'interpolation sont des étapes ultérieures. Un export de 35–80 s nécessitera plusieurs plans pour l'instant.

L'historique conserve le clip brut `animate-N.mp4`, le pilote normalisé `animate-N.driver.mp4`, l'identité normalisée `animate-N.reference.png` et `animate-N.workflow.json` (seed, ID, graphe), dans le dossier du rendu, plus les sources et le MP4 final. Le pilote et le portrait sont copiés localement et contrôlés par empreinte avant rendu. Un délai de tâche dépassé ne l'annule pas automatiquement : vérifier ComfyUI avant de relancer. Aucun transfert vers un service vidéo cloud effectué par le connecteur MSS.

## Validation

- `node tools/test-mss-ai-video-studio-p6-2.mjs` : validation des références, SHA, durées, syntaxe UI.
- `python tools/test-mss-ai-video-studio-animate.py` : **serveur ComfyUI simulé**. Vérifie le contrat côté client, double upload, graphe, diagnostic, échec explicite, et montage FFmpeg réel en 1080 × 1920 (60 images). Le mock renvoie une vidéo KILLER existante : ce n'est pas une génération IA.
- Régression : `python tools/test-mss-ai-video-studio-wan.py`, `node tools/test-mss-ai-video-studio-p5.mjs`, `node tools/test-mss-ai-video-studio-p4.mjs`.
- Pas de test GPU, de modèle 14B réel, de pose DWPose réelle ou d'interface interactive Windows dans l'environnement de développement. Le premier rendu réel sur le PC est un jalon de validation indispensable.
