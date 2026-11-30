# MSS AI VIDEO STUDIO — P5 audio + P6.1 Wan local

Base : Darts-Counter-V7(17). P4 déjà intégré. Le launcher vidéo était absent de cette archive et est restauré. Aucune modification du moteur d'application MSS ni du serveur Cloudflare. Les exports restent privés, `NOT_PUBLISHED`.

## Trois types de scènes

- Affiches et Awena 2D : comportement P4 conservé.
- Clips : extraits des MP4 X01/KILLER d'origine (choisir début, durée et audio original). Un dossier local `MSS_VIDEO_CLIPS` peut fournir jusqu'à 20 autres MP4 (256 Mio maximum par fichier, noms ASCII simples). FFprobe et SHA-256 contrôlent les sources. Ce dossier peut accueillir les sorties d'autres outils locaux, par exemple Wan Animate, Blender, LTX-Video, un outil de lipsync ou un montage manuel ; ces outils ne sont pas eux-mêmes installés par ce patch.
- Awena / Wan : image-vers-vidéo par ComfyUI local. Sélectionner la scène Awena, le moteur Wan 2.2, la référence portrait ou plateau KILLER (image issue de la vidéo officielle à 3,5 s, recadrée avant les sous-titres), le niveau de qualité, la durée de 1 à 5 s et le prompt de mouvement. Le mode plateau utilise des résolutions 384x544 ou 512x704 ; le portrait, 512x512 ou 768x768. Le moteur génère à 24 FPS ; le montage normalise à 30 FPS, Full HD. L'export Full HD ne signifie pas que le modèle a généré nativement en 1080p. Les titres sont ajoutés après génération pour garder les mots exacts. Le clip brut et le workflow (seed, ID de tâche) sont conservés dans le dossier du rendu. Pas de fallback silencieux vers les zooms 2D.

## Installation Wan : une fois sur la machine de rendu

1. Installer ComfyUI et ses dépendances GPU selon https://docs.comfy.org/installation/ ; vérifier la compatibilité GPU (commande Windows `nvidia-smi` pour NVIDIA). Utiliser un ComfyUI de confiance, à jour, en local uniquement, sur `127.0.0.1:8188`. Ne pas exposer ce serveur à Internet. Ne pas installer de nœuds tiers non vérifiés.
2. Suivre le guide officiel https://docs.comfy.org/tutorials/video/wan/wan2_2 et choisir Wan2.2 TI2V 5B. Installer les trois poids en gardant exactement les noms :
   - `models/diffusion_models/wan2.2_ti2v_5B_fp16.safetensors` (9,31 Go)
   - `models/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors` (6,27 Go)
   - `models/vae/wan2.2_vae.safetensors` (1,31 Go)
   Total annoncé par le template officiel : environ 17 Go de poids, en plus de ComfyUI et de la place disque des exports. Les modèles ne sont pas inclus. Le guide indique que 8 Go de VRAM peuvent convenir avec offloading ; ceci n'est pas une garantie de vitesse ni de compatibilité sur tous les PC.
3. Démarrer ComfyUI, puis `MSS_AI_VIDEO_STUDIO_OUVRIR.cmd`. Cliquer sur le diagnostic du studio : la présence des nœuds et modèles est vérifiée par `/object_info`. Ce diagnostic ne prouve pas qu'un rendu tient en VRAM.
4. Ajouter Awena, sélectionner Wan, commencer par 2 secondes en mode Essai. Exemple de prompt : `Same stylized female sports presenter in a neon darts studio, natural blinking, subtle head turn, both hands make a small explanatory gesture, fixed camera, consistent outfit, smooth motion.` Cliquer sur EXPORTER MP4. Suivre le journal. Si le GPU échoue, consulter ComfyUI. Un timeout n'annule pas automatiquement la tâche ComfyUI ; vérifier la file avant de relancer. Aucune requête vers un service vidéo cloud, aucun crédit.

Le workflow natif est construit côté Python à partir des nœuds du workflow officiel Wan 2.2 5B (UNETLoader, CLIPLoader, VAELoader, Wan22ImageToVideoLatent, KSampler, etc.). Seul le serveur loopback fixe est accessible, pas de proxy ni redirection. Le connecteur ne télécharge aucun poids automatiquement.

## Audio local

- **Piper** : installer dans le même Python que le studio (`py -3 -m pip install piper-tts`, ou environnement choisi par `MSS_VIDEO_PYTHON`). Télécharger un modèle de voix FR selon https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/CLI.md. Configurer `MSS_VIDEO_PIPER_MODEL` avec le chemin absolu du `.onnx` ; le `.onnx.json` doit être à côté. Vérifier la licence de la voix pour les campagnes commerciales. Une voix Piper n'est pas la voix officielle d'Awena.
- **eSpeak / eSpeak-NG** : voix française de secours/test, non neuronale, à installer dans PATH. Jamais utilisée automatiquement si Piper est absent. Le choix reste explicite.
- Musique : `MSS_VIDEO_MUSIC` = chemin absolu d'un WAV/MP3 local dont tu détiens les droits. Cocher la musique et régler son volume (25 % par défaut). Le moteur boucle la musique, applique un fondu de fin et mixe en AAC avec limiteur. Les extraits de clips peuvent conserver leur audio. Les scripts Awena sont placés sur leur créneau hors chevauchement de transition. Le débit n'est accéléré que de manière bornée ; si trop long, allonger la scène ou raccourcir le texte. Pas de coupe automatique de mots. Aucun clonage vocal ni synchronisation labiale dans P5.
- Exemple PowerShell, depuis le projet (adapter les chemins puis redémarrer entièrement la console MSS si déjà ouverte) :

```powershell
$env:MSS_VIDEO_PIPER_MODEL = 'D:\MSS\voix\fr_FR-siwis-medium.onnx'
$env:MSS_VIDEO_MUSIC = 'D:\MSS\audio\musique.mp3'
$env:MSS_VIDEO_CLIPS = 'D:\MSS\clips'
.\MSS_AI_VIDEO_STUDIO_OUVRIR.cmd
```

Les variables sont locales à la session. Si le launcher réutilise un serveur MSS déjà lancé, le fermer avant de le relancer depuis ce terminal. FFmpeg et FFprobe doivent être dans PATH. L'interface de bureau P1 demeure indépendante. Le mixage et les scripts sont disponibles via l'interface web.

## Contrôles

- `node tools/test-mss-ai-video-studio-p4.mjs` : régression trois formats, transitions, repères.
- `node tools/test-mss-ai-video-studio-p5.mjs` : export mixte réel (clip KILLER, audio AAC, narration eSpeak si disponible, 168 frames à 30 FPS, 5,6 s) + validations.
- `python tools/test-mss-ai-video-studio-wan.py` : test API avec serveur ComfyUI **simulé** qui renvoie un MP4 existant ; vérifie upload, workflow, récupération, échec et intégration dans le montage. Ne constitue pas un test de génération neuronale réelle.

## Objectif qualité X01/KILLER

Vidéos de référence : 720x1280, 25 FPS, X01 ~34,7 s ; KILLER ~79,9 s, audio embarqué. Au-delà des gestes génératifs courts de Wan, les prochaines étapes doivent inclure le transfert contrôlé de mouvement/expressions (Wan 2.2 Animate, workflow distinct avec vidéo de référence), la synchronisation labiale avec l'audio local, les plans longs découpés avec continuité du personnage, les sous-titres temporisés et le contrôle de fidélité visuelle. Aucune équivalence qualitative avec ces vidéos n'est revendiquée sans test GPU et validation humaine. Les moteurs additionnels et leur poids ne sont pas intégrés à ce patch.
