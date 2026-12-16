# UNIVERSAL P17 — Compatibilité AudD et diagnostic
Base : Darts-Counter-V7(29). Remplacer uniquement les fichiers contenus dans le ZIP.

- Le navigateur privilégie OGG, sinon WebM/Opus converti localement en WAV PCM16 mono 16 kHz (10 secondes maximum, 320 044 octets). M4A reste une alternative si nécessaire. Aucune image ni vidéo n'est envoyée.
- Le relais accepte WAV, conserve les formats historiques et transmet uniquement des codes numériques/statuts techniques d'AudD, jamais les messages bruts, la clé ni l'audio en réponse.
- La topnav affiche le code AudD quand disponible. Le centre de contrôle explique les codes de clé, quota, abonnement, format, transport et timeout.
- Les quotas, le délai de fin d'essai, la détection automatique/manuelle et les passerelles natives restent inchangés. Aucun retry automatique d'une erreur fournisseur, afin de préserver le quota.

## Validation
Tests Node P8, P10, P13/P16, P15 et P17 exécutés avec succès. TypeScript strict sur le relais et le module audio réussi. Chromium réel : capture d'un signal synthétique via MediaRecorder, décodage WebM et WAV de 9,96 s, 16 kHz, PCM16 mono, validé par ffprobe et transmis au relais local simulé. Le service AudD réel n'a pas reçu de requête dans ces tests.

## Test public
Déployer le frontend ET les Pages Functions du patch. Actualiser la page publique. Lancer la musique dans un onglet Chrome, choisir cet onglet (audio activé) via Détecter maintenant, revenir dans MSS. Si le titre ne remonte pas, le centre de contrôle affichera le code exact du fournisseur si AudD en renvoie un. Le statut GET ready ne valide pas le token ni la reconnaissance. Ne pas changer le secret à l'aveugle.
