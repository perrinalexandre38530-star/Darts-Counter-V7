# MSS AI VIDEO STUDIO — P6.3 : LivePortrait + MuseTalk 1.5

Base : Darts-Counter-V7(22). P6.2 intégré. Ce patch ajoute deux connecteurs CLI locaux, sans modifier ComfyUI ni les modèles Wan existants. Aucun envoi vers une API vidéo payante, aucun téléchargement automatique de poids par MSS, aucune publication. Les environnements Python des moteurs sont distincts du Python du studio. Le diagnostic détecte les fichiers principaux, pas l'intégralité des dépendances ni la compatibilité GPU.

## Installation sur Windows (une seule fois)

Installer les moteurs dans des dossiers dédiés **hors du dépôt MSS** ; suivre les instructions officielles de chaque projet pour Python, PyTorch/CUDA, FFmpeg et les poids compatibles avec la version installée. Les modèles et environnements ne sont pas inclus dans le ZIP. Tester d'abord les exemples officiels de chaque moteur, puis noter le commit utilisé. Ne pas installer les dépendances dans le Python de MSS ou de ComfyUI.

- LivePortrait : https://github.com/KlingAIResearch/LivePortrait — utiliser le projet officiel et sa structure `pretrained_weights` (base_models, landmark, stitching et InsightFace buffalo_l). Le CLI attendu est `inference.py -s ... -d ... -o ... --animation_region ... --flag_crop_driving_video`. **Attention : poids InsightFace standard non commerciaux. Réserver ce connecteur à des essais internes non commerciaux jusqu'à obtention des droits ou remplacement par une chaîne avec détecteur autorisé.** Voir https://github.com/KlingAIResearch/LivePortrait/blob/main/LICENSE. Pour une campagne commerciale, ne pas utiliser ce moteur dans sa configuration standard.
- MuseTalk 1.5 : https://github.com/TMElyralab/MuseTalk — suivre la procédure d'installation officielle (poids V1.5, Whisper, VAE, pose et parsing inclus). Le CLI attendu est `python -m scripts.inference`, option `--version v15`, fichiers `models/musetalkV15/unet.pth` et `models/musetalkV15/musetalk.json`. Vérifier les licences de tous les modèles et dépendances pour l'usage publicitaire, même si le projet autorise l'usage commercial de son propre modèle. Les moteurs peuvent échouer sur des visages très stylisés.

Configurer les quatre variables d'environnement **utilisateur Windows** (Paramètres système avancés > Variables d'environnement). Exemples à remplacer par les vrais chemins :

```bat
set "MSS_VIDEO_LIVEPORTRAIT_ROOT=C:\MSS_ENGINES\LivePortrait"
set "MSS_VIDEO_LIVEPORTRAIT_PYTHON=C:\MSS_ENGINES\LivePortrait\venv\Scripts\python.exe"
set "MSS_VIDEO_MUSETALK_ROOT=C:\MSS_ENGINES\MuseTalk"
set "MSS_VIDEO_MUSETALK_PYTHON=C:\MSS_ENGINES\MuseTalk\venv\Scripts\python.exe"
```

Ces commandes `set` sont temporaires pour la console CMD en cours ; y lancer `MSS_AI_VIDEO_STUDIO_OUVRIR.cmd` après les quatre commandes, ou enregistrer les variables dans les paramètres Windows puis redémarrer la console MSS. Les deux connecteurs utilisent des dossiers de travail temporaires à noms alphanumériques dans leurs dépôts (droits d'écriture requis) et des chemins relatifs pour les appels FFmpeg internes des projets. L'inférence utilise les modèles installés localement (HF_HUB_OFFLINE et TRANSFORMERS_OFFLINE activés) ; installer et tester tous les poids en amont. Arrêter ComfyUI si nécessaire pour libérer la VRAM avant un test LivePortrait/MuseTalk autonome ; une chaîne Wan + MuseTalk peut nécessiter de libérer la mémoire ComfyUI manuellement en cas d'OOM. Aucun GPU n'est testé dans le diagnostic MSS.

## Création dans le studio

1. Redémarrer le lanceur MSS, ouvrir http://127.0.0.1:4184/video/ et Diagnostic. LivePortrait et MuseTalk ont chacun un statut.
2. Ajouter une scène Awena. LivePortrait permet de choisir une vidéo de référence X01/KILLER ou un clip importé via `MSS_VIDEO_CLIPS`, un début et une région (visage complet, expression, pose, yeux). Préférer le portrait officiel et une référence de visage bien cadrée. Durée 1–5 s. Transfert de mouvements faciaux seulement ; pas une animation des bras. Le résultat est normalisé à 30 FPS, pas une interpolation neuronale.
3. Pour une vraie gestuelle, utiliser Wan Animate 14B ou Wan 5B. Cocher « Synchroniser les lèvres — MuseTalk » pour ajouter la passe audio sur **n'importe laquelle des trois scènes IA Awena**. Pas sur les affiches ni les scènes 2D. Sélectionner une voix locale (Piper configuré ou eSpeak) et saisir un script court ; 1–5 secondes par plan. Commencer par « Bonjour ! » en 2 s sans transition. Piper reste préférable pour la qualité vocale ; la voix officielle Awena n'est pas clonée.
4. Exporter. La piste vocale est synthétisée une seule fois. La vitesse est ajustée seulement si nécessaire (max 1,35×), puis les silences de transition et la durée exacte sont calculés à 48 kHz (1600 échantillons par frame à 30 FPS). MuseTalk reçoit ce WAV, et le mixeur utilise le même WAV sans deuxième changement de vitesse ; les pistes musique et son d'origine des autres clips sont ajoutées ensuite. L'audio du moteur IA n'est pas réutilisé. Si le texte ne tient pas, le rendu échoue explicitement : allonger/raccourcir la scène/le texte.
5. Vérifier visuellement le visage, les lèvres, la stabilité des yeux, la cohérence du personnage et l'absence de déformations. Les clips de sortie sont vérifiés en durée et nombre d'images, mais aucun contrôle biométrique ou qualitatif automatique n'est encore intégré. L'historique conserve les sources, `liveportrait-N.mp4`, `musetalk-N.mp4`, `lip-voice-N.wav` et journaux `.log` pour les traitements concernés. Aucun remplacement silencieux par un effet 2D en cas d'échec. Pas d'export commercial LivePortrait standard.

## Tests et limites

- `node tools/test-mss-ai-video-studio-p6-3.mjs` : paramètres, intégrité, voix obligatoire, régions et syntaxe JS navigateur.
- `python tools/test-mss-ai-video-studio-face.py` : **CLIs simulées** (les faux moteurs recopient un clip existant). eSpeak réel, durée et silence en échantillons, export FFmpeg réel 1080 × 1920, 78 images, AAC et échec explicite. Ce test n'est pas une génération neuronale.
- Régression : `node tools/test-mss-ai-video-studio-p6-2.mjs` et `node tools/test-mss-ai-video-studio-p5.mjs`.
- Aucun test GPU, de détection de visage réel, de synchronisation labiale neuronale réelle, ni d'interface interactive Windows effectué ici. La qualité X01/KILLER n'est pas encore démontrée. Les modèles ne sont pas fournis. Le connecteur officiel LivePortrait standard est réservé aux essais internes non commerciaux ; étudier une variante MediaPipe pour les futurs spots commerciaux. Les performances et la prise en charge du personnage stylisé devront être validées sur la machine cible.
