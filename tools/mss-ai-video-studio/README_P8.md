# P8 — MSS AI DIRECTOR (premier socle)

Base Darts-Counter-V7(40), P7 conservé. Arrêter la console, extraire le patch à la racine, relancer MSS_AI_VIDEO_STUDIO_OUVRIR.cmd puis ouvrir http://127.0.0.1:4184/video/#director.

1. Saisir une mission, choisir le thème (auto ou explicite), la durée entière de 8 à 60 secondes, le format et la méthode de réalisation.
2. Préparer le storyboard. Aucun rendu n'est lancé. Le planificateur local à modèles reconnaît X01, KILLER et TRAINING, sinon MSS général. Il n'est pas un LLM, n'interprète pas toutes les consignes libres, et ne traduit pas la narration. Les dialogues sont des exemples courts en français ; relire et personnaliser les titres, textes, prompts et durées dans le montage.
3. Charger le storyboard dans le montage (confirmation si remplacement). L'export est une action séparée. Les réglages de post-production peuvent être adaptés après chargement.
4. Exporter MP4 et contrôler la vidéo dans l'historique. Rien n'est publié automatiquement.

Modes :
- Nouveaux plans IA : alternance Wan 5B (Awena sur son plateau officiel) et LTX (scènes thématiques) avec une affiche MSS finale. Plans de 1 à 5 s, durée maximale 60 s au total (12 scènes). Option MuseTalk avec une voix locale. Une suite de plans ne garantit pas la continuité d'un personnage ou d'un décor.
- Extraits officiels : X01 ou KILLER uniquement, conservation de l'audio original si présent, puis affiche finale. Extraits continus depuis le début de la vidéo, durée source vérifiée. Aucune animation nouvelle, aucune nouvelle voix.
- Montage 2D : portrait officiel, dialogues modifiables et affiche finale. Choix explicite, jamais un repli automatique.

Les moteurs doivent être configurés via le gestionnaire P6.8. Aucune installation, API payante ou génération externe déclenchée par le planificateur. Le mode neural doit être validé sur un GPU avec modèles. P7 reste disponible séparément pour les campagnes d'affiches dans les 22 langues. Les projets exportés utilisent l'historique existant ; pas encore de gestion persistante de missions/scénarios ni d'orchestration LLM. La validation éditoriale et les droits des médias restent nécessaires avant diffusion.

Test : `node tools/test-mss-ai-video-studio-p8.mjs` (Python 3.10+, FFmpeg/FFprobe, sources officielles et catalogue requis).
