# MSS AI VIDEO STUDIO P6.8 — Mise en service réelle

Base : Darts-Counter-V7(33), P6.7 conservé. Arrêter la console après les rendus (Ctrl+C), extraire le patch à la racine, relancer `MSS_AI_VIDEO_STUDIO_OUVRIR.cmd`. Ouvrir http://127.0.0.1:4184/video/#manager. Aucun déploiement Cloudflare.

## Priorité 1 : premier essai local

1. Cliquer Diagnostic et Tester un vrai MP4 (1 s). Installer Python 3.10+ et FFmpeg/FFprobe si nécessaire (voir P6.7). Le test H.264 ne valide pas les moteurs IA.
2. Consulter la RAM, le disque et la VRAM. Avec 8 Gio VRAM NVIDIA ou plus, Wan 5B en qualité Essai est un candidat, sans garantie de compatibilité. Pour les autres GPU, consulter les exigences de ComfyUI. Ne pas lancer plusieurs rendus en parallèle.
3. Installer ComfyUI de confiance selon https://docs.comfy.org/installation. Choisir la distribution adaptée au GPU. Arrêter ComfyUI avant de déposer les poids.
4. Double-cliquer sur `MSS_AI_VIDEO_INSTALLER_WAN.cmd` à la racine MSS. Indiquer le dossier ComfyUI contenant `main.py` et `models` (pour une distribution portable, généralement le sous-dossier `ComfyUI`). Le script présente les poids manquants et demande de saisir OUI. Le téléchargement est direct depuis Hugging Face / Comfy-Org et ne nécessite ni clé API ni abonnement. Environ 18,2 Go décimaux (16,9 Gio). Il faut prévoir au moins 20,4 Go libres si aucun poids n'est installé, en plus de ComfyUI, des dépendances et des exports.
5. Relancer ComfyUI exclusivement sur 127.0.0.1:8188. Vérifier le workflow officiel : https://docs.comfy.org/tutorials/video/wan/wan2_2. Dans le studio cliquer Diagnostic, puis sélectionner Wan 5B dans MISE EN SERVICE et Lancer un essai réel. Le test utilise le plateau officiel Awena, 2 s en qualité Essai, sans son. Le résultat apparaît dans l'historique avec son temps de traitement. Ouvrir le MP4 et contrôler les yeux, le visage, les mains et la continuité ; la présence d'un MP4 ne suffit pas à valider sa qualité. Un timeout n'annule pas forcément la tâche ComfyUI : vérifier sa file avant de relancer. Aucune substitution par un zoom 2D.

## Contrôle des téléchargements

Les trois fichiers `.safetensors` correspondent aux noms exacts du connecteur Wan 5B existant. Les URLs et empreintes SHA-256 sont intégrées à `install_wan.py` à partir des fiches de l'éditeur :
- https://huggingface.co/Comfy-Org/Wan-2.2/blob/bcd839189de217703be0450c4f3736062a4a4873/split_files/diffusion_models/wan2.2_ti2v_5B_fp16.safetensors
- https://huggingface.co/Comfy-Org/Wan-2.2/blob/f97505f0d38bea4897c970db66cb5f97f73676de/split_files/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors
- https://huggingface.co/Comfy-Org/Wan-2.2/blob/main/split_files/vae/wan2.2_vae.safetensors

Le VAE est téléchargé depuis main mais son empreinte est fixée ; si le fichier change le téléchargement est refusé. Le script ne télécharge que des poids, pas de code exécutable. Chaque fichier est écrit dans un fichier temporaire, taille bornée et SHA-256 vérifié, puis publié sans écraser un fichier existant. Les poids existants sont vérifiés et conservés s'ils correspondent ; sinon le script s'arrête. Les fichiers partiels sont supprimés après échec normal, pas de reprise intra-fichier. Après un arrêt brutal, supprimer manuellement un éventuel `.mss-part` uniquement après avoir vérifié qu'aucun installateur n'est actif. Les fichiers déjà terminés ne sont pas retéléchargés. Pour vérifier sans téléchargement : `MSS_AI_VIDEO_INSTALLER_WAN.cmd --check` depuis cmd.exe. Cette vérification peut prendre du temps (lecture complète des poids). Uniquement les modèles standard dans `ComfyUI/models` sont pris en charge par cet assistant ; les autres chemins ComfyUI restent à gérer manuellement.

## Essais indépendants du montage

Le menu propose 10 profils : Wan, Animate, LTX, Blender, LivePortrait, MuseTalk (+ Wan et Piper), RIFE (+ Wan), Real-ESRGAN (+ Blender), Piper et eSpeak. Ils utilisent le pipeline de production existant. L'essai RIFE utilise un clip Wan natif à 24 FPS pour déclencher réellement l'interpolation ; Real-ESRGAN utilise une scène Blender courte. Les résultats restent dans l'historique local, taggés ESSAI, non publiés. Le temps affiché est le temps de traitement global après préparation, pas un benchmark GPU pur. Les moteurs doivent être détectés pour activer le bouton ; le serveur contrôle à nouveau leur disponibilité, les ressources et la confirmation locale. Les autres moteurs doivent être installés/configurés avec les guides P5–P6.7. LivePortrait standard : essais internes seulement. Vérifier les licences des voix et des modèles avant diffusion commerciale.

## Tests et limitations

- `python tools/test-mss-ai-video-install-wan.py` : flux simulés, SHA-256, taille, nettoyage, non-écrasement, aucun poids téléchargé.
- `node tools/test-mss-ai-video-studio-p6-8.mjs` : validation des 10 projets, sécurité HTTP, syntaxe navigateur, export réel eSpeak si disponible (3 s, 90 images, H.264/AAC, Full HD vertical).
- `node tools/test-mss-ai-video-studio-p6-7.mjs` : régression gestionnaire et MP4 réel.
- `node tools/test-mss-ai-video-studio-p6-5.mjs`, `node tools/test-mss-ai-video-studio-p6-6.mjs`, `python tools/test-mss-ai-video-studio-post.py` : validation et post-production (CLI neuronales simulées).

Aucune inférence GPU, aucun téléchargement de 18 Go et aucun test Windows interactif n'ont été effectués dans l'environnement de développement. Pas d'installation automatique de ComfyUI, des pilotes ou des autres moteurs. Les profils ne garantissent pas la qualité X01/KILLER. Le premier essai Wan sur le PC reste prioritaire avant l'automatisation multilingue et les robots réalisateurs.
