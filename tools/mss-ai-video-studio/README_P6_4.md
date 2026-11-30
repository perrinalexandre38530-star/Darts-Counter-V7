# MSS AI VIDEO STUDIO P6.4 — LTX local + version de console

Base exacte : Darts-Counter-V7(23), P6.3 intégralement présent. Patch incrémental, pas de réinstallation MSS/Cloudflare.

## Mise à jour

1. Attendre la fin de tout rendu et de toute mission en cours. Fermer le terminal de MSS AI CONTROL (Ctrl+C), pas seulement l’onglet Chrome. Ne pas arrêter ComfyUI s’il travaille.
2. Extraire le patch à la racine du projet. Relancer `MSS_AI_VIDEO_STUDIO_OUVRIR.cmd`.
3. Vérifier la carte et `/video/` : les deux doivent afficher P6.4. Le lanceur vérifie désormais la version via `/api/health`, et refuse de rouvrir silencieusement une ancienne instance ; aucun arrêt forcé automatique.

## Installer LTX (une fois, hors dépôt)

- Installer ou mettre à jour ComfyUI local (voir https://docs.comfy.org/installation). Le serveur doit écouter uniquement en boucle locale sur `127.0.0.1:8188`. Les nœuds natifs `CreateVideo` et `SaveVideo` doivent être présents.
- Ce connecteur utilise **LTX-Video 0.9.5 2B non distilled**, pas LTX-2/2.5. Le graphe natif est décrit dans https://github.com/comfyanonymous/ComfyUI_examples/tree/master/ltxv et https://github.com/Comfy-Org/ComfyUI/blob/master/comfy_extras/nodes_lt.py. Modèles et instructions : https://github.com/Lightricks/LTX-Video et https://docs.comfy.org/tutorials/video/ltxv.
- Placer `ltx-video-2b-v0.9.5.safetensors` dans `ComfyUI/models/checkpoints/` et `t5xxl_fp16.safetensors` dans `ComfyUI/models/text_encoders/` (ou le dossier CLIP reconnu par votre installation). Redémarrer ComfyUI et tester son exemple officiel avant MSS. Modèles non inclus. Aucun téléchargement automatique ni appel payant.
- Les variables Windows `MSS_LTX_CHECKPOINT` et `MSS_LTX_ENCODER` permettent de changer les noms de fichiers du modèle et de l’encodeur, mais uniquement vers un checkpoint LTX 0.9.x compatible avec ce graphe (non distilled). Elles ne rendent pas les architectures LTX-2 compatibles. Le diagnostic vérifie les nœuds et les choix de modèles ; pas les poids, licences ou l’inférence. Vérifier les licences de chaque modèle et dépendance pour les publicités MSS. Ne pas utiliser LivePortrait standard en production commerciale sans droits appropriés (voir P6.3).

## Créer un plan

- Dans la bibliothèque, choisir LTX STUDIO CINÉMATIQUE, un exemple (fléchettes ou multisports) ou Personnalisé. Ajouter un plan puis décrire sujet, action, cadrage, mouvement caméra et éclairage (anglais conseillé). Durée 1–5 s. Essai/Qualité. Mélanger avec les affiches officielles et scènes Awena. LTX génère les plans sans texte ni logo imposé ; le modèle peut déformer les objets et les cibles. Contrôler chaque clip.
- Pour l’image-vers-vidéo, ajouter une scène Awena et choisir LTX — mouvement cinématique. Sélectionner le portrait ou le plateau et rédiger le prompt. MuseTalk reste facultatif et nécessite une voix et un script.
- Le format de génération suit le projet. Vertical : 384x672 ou 576x1024 ; horizontal : dimensions inversées ; carré : 384 ou 576. 24 FPS natifs, nombre de frames arrondi à 8n+1. Montage final 30 FPS Full HD H.264 (conversion FPS classique, pas interpolation IA). Le son est celui du studio audio, pas de génération audio LTX. Le modèle brut et le workflow JSON restent dans le dossier du rendu, avec les fichiers de référence.
- Diagnostic : section Moteurs locaux, détection NVIDIA via nvidia-smi (nom et VRAM), statut des connecteurs. Absence de NVIDIA détectée n’est pas preuve d’incompatibilité des autres GPU. Pas d’installation automatique à ce stade. Ne pas confondre modèles détectés et génération réussie.
- Si un moteur manque ou échoue, l’export LTX est bloqué ou échoue explicitement : pas de remplacement par un diaporama. Les modes 2D et clips restent utilisables. Ne pas relancer une tâche ComfyUI encore en cours.

## Tests et limites

`node tools/test-mss-ai-video-studio-p6-4.mjs` ; `python tools/test-mss-ai-video-studio-ltx.py`. Le second simule ComfyUI et produit un véritable montage FFmpeg à partir de clips synthétiques. Ce n’est pas une preuve d’inférence LTX ni de qualité X01/KILLER. Tests précédents P5/P6.2/P6.3 également disponibles. Test sur GPU et interface Windows restant à faire.
