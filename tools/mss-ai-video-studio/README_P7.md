# MSS AI VIDEO STUDIO — P7 · Studio multilingue

Base : Darts-Counter-V7(36). Les modules P6.8 et antérieurs sont conservés.

## Utilisation
1. Arrêter MSS AI CONTROL (Ctrl+C dans le terminal, après tout rendu), extraire le patch à la racine du dépôt puis relancer `MSS_AI_VIDEO_STUDIO_OUVRIR.cmd`.
2. Ouvrir http://127.0.0.1:4184/video/#multilingual. Sélectionner une ou plusieurs des 22 langues, une affiche ou les trois, format, durée et modèle. La série est indépendante de la timeline courante.
3. Choisir Sans voix (par défaut) ou eSpeak (voix de test locale). Le diagnostic détecte les langues réellement installées. Une langue absente interdit le lancement avec voix : ne bascule pas vers le français. Préférer 10–15 s par affiche pour les voix longues. Si la durée ne suffit pas, le rendu échoue explicitement plutôt que de tronquer la narration.
4. Cliquer Contrôler les variantes. Vérifier les textes et durées. Cliquer Exporter les variantes puis confirmer. Garder la page ouverte. Un seul rendu à la fois ; arrêt à la première erreur. Le bouton Arrêter termine le plan en cours puis ne lance pas le suivant. Rechargement/fermeture de la page : la série n'est pas reprise automatiquement, le rendu serveur déjà lancé peut finir.
5. Chaque MP4 est identifié par sa langue dans l'historique et le nom téléchargé. Les dossiers de travail sont conservés hors du dépôt. Les 30 dernières productions sont visibles ; pas de suppression automatique. Valider les fichiers avant diffusion.

## Sources et qualité
Les affiches V2 existantes sont utilisées sans modification, avec vérification SHA-256, statut de rejet et cohérence de langue. Le script reprend le titre, le sous-titre et l'appel à l'action du catalogue, sans traduction automatique ni voix officielle Awena. L'aperçu et le rendu doivent avoir les mêmes hashes et scripts. Les affiches non encore approuvées restent des brouillons exportables comme auparavant, jamais publiés. Aucun coût de crédits ni API payante. Les campagnes P7 sont des montages d'affiches, pas des générations neuronales. Les langues et la qualité eSpeak dépendent de l'installation ; Piper multilingue, doublage d'Awena et production IA multilingue restent à développer. Les moteurs P6 doivent encore être installés et validés sur le GPU réel.

## API locale (pour le futur réalisateur)
Les routes POST `/video/campaign-plan` et `/video/campaign` utilisent le token de la session et vérifient l'origine locale, avec `confirm:true`. Options : `locales` (liste de codes), `campaign` (`all`, `campaign_01` à `campaign_03`), `format`, `seconds` (1–15 ; 6–15 avec voix), `preset` (`simple`, `dynamic`, `premium`), `voice` (`none`, `espeak`). Le plan retourne pour chaque langue les scènes (id, sha, script) et la durée. Pour exporter : une seule langue par requête et `expected` égal aux scènes du plan (id, sha, script). Polling authentifié GET `/video/job/<id>` ; READY ou FAILED/INTERRUPTED. Aucune publication.

## Tests
Depuis la racine : `node tools/test-mss-ai-video-studio-p7.mjs` (FFmpeg, FFprobe, Python nécessaires ; branche voix si eSpeak présent). Contrôle 22 langues, 66 sources, validation, refus d'accès externe, deux MP4 réels FR/JA et export EN avec AAC. Tests P6.5 à P6.8 conservés ; les assertions de version P6.5–P6.7 acceptent maintenant les versions majeures ultérieures. Interface Windows et génération neuronale non testées ici.
