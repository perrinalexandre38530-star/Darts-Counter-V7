# MUSIC CONNECT UNIVERSAL P21-V45 — Qualité du signal

Base exclusive : Darts-Counter-V7(45).zip. Déploiement simultané du frontend et des Pages Functions requis pour le nouveau profil audio. Le frontend revient au profil historique 10 s/16 kHz si le relais ne signale pas P21-V45, afin de ne pas provoquer de rejet de taille pendant un déploiement partiel.

## Diagnostic
- 17/12/2026 : GET public recognize répond `revision:P20-V42, enabled:true, status:ready, sampleTest:true`. Ce résultat ne prouve pas une reconnaissance réussie.
- Capture utilisateur : YouTube partagé, affichage « Morceau non reconnu ». La réponse peut être un vrai résultat vide ou un résultat incomplet. P21 distingue désormais ces cas.
- Endpoint Windows public : `githubHttp:403` ; le lien de secours vérifié P20 est conservé. Pas de modification des bridges natifs.

## Corrections
- Enregistrement jusqu'à 12 s, débit demandé 192 kbit/s, décodage 44,1 kHz, WAV PCM16 mono ou stéréo suivant les canaux effectivement décodés. Pas d'augmentation artificielle du niveau. Le taux de bits demandé reste soumis au navigateur.
- Contrôle local du PCM final (énergie AC par canal, fraction de blocs actifs, durée). Les clips trop courts, plats ou silencieux sont rejetés avant envoi. Pas de conservation d'audio ni de nouvel envoi automatique hors des quotas existants.
- Limite des WAV augmentée à 2304 KiB ; au-delà du plafond historique, format PCM canonique, taille, fréquence, canaux et durée vérifiés côté serveur. Autres formats inchangés. Quotas, date de fin d'essai, secret, HMAC, restriction origine et blocage des redirections inchangés.
- Diagnostic de qualité dans le panneau musical ; réponse mal formée signalée comme erreur, non comme absence de correspondance. Aucun titre fictif. Le test de référence P20 reste utilisable.
- Pas de nouvel état React : réutilisation de l'état de diagnostic. Garde-fou HMR conservé. Dimensions TOPNAV inchangées ; seule l'étiquette de révision est mise à jour.

## Contrôles effectués
- 15 suites Music Universal, 5 suites Bandcamp, test TOPNAV P4.1, garde-fou musique et garde-fou HMR (32 cas simulés), tous réussis sur le périmètre extrait.
- TypeScript : vérification isolée du module audio et du relais, transpilation TSX ciblée. Build global Vite non exécuté (dépendances complètes indisponibles).
- Chromium headless : capture d'un signal stéréo synthétique (pas de partage d'écran réel), production d'un WAV 11,94 s, 44 100 Hz, 2 canaux, PCM s16le, 2 106 260 octets, -17 dBFS, 100 % de blocs actifs. FFprobe confirme le fichier. Le même fichier passe le test multipart du relais simulé, octets intacts.
- AudD simulé ; aucun appel de reconnaissance réel ni dépense déclenchée. Aucune validation native Windows/Android réelle. Pas de déploiement effectué.

## Validation sur la page publique
Intégrer uniquement ce ZIP, déployer avec Pages Functions. Vérifier la révision P21-V45 dans le centre de contrôle. Tester AudD (1 analyse) sans partage préalable ; ensuite partager le véritable onglet musical en mode manuel ou automatique. Si absence de correspondance, relever le résultat du test de référence et le diagnostic du signal de l'extrait. Le catalogue AudD peut ne pas contenir un titre même si la capture est valide. L'accès universel aux métadonnées des autres logiciels n'est pas possible directement depuis le navigateur ; les passerelles natives restent complémentaires.
