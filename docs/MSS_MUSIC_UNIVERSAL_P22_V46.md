# MSS Music Connect — P22-V46

Base exclusive : Darts-Counter-V7(46).zip. Patch de fichiers créés/modifiés uniquement.

## Utilisation publique

Après le déploiement habituel des fichiers web et Pages Functions, ouvrir le centre de contrôle musical. Dans MSS MUSIC CONNECT · WEB, choisir « Suivi automatique » (ou « Lire le titre » pour une lecture unique). Sélectionner l'ONGLET Chrome musical, non une fenêtre ou le bureau. Laisser visible la ligne artiste – titre. La zone par défaut vise le bas à gauche du lecteur YouTube ; si nécessaire arrêter le partage et changer de zone. Le suivi réutilise le même partage et relit environ toutes les dix secondes lorsque MSS est visible. Le navigateur impose une nouvelle autorisation après rechargement. Le titre n'est pas une preuve d'état de lecture. En cas d'ambiguïté ou de titre absent, MSS ne devine pas et retire les métadonnées. Pas de pochette inventée.

La méthode est indépendante d'AudD et de ses quotas. Aucun audio n'est capturé pour la lecture visuelle. Seul un recadrage est traité dans le navigateur. TextDetector est utilisé s'il fonctionne, sinon le moteur Tesseract.js 6.0.1 est chargé à la demande depuis jsDelivr (core 6.0.0 et modèle anglais 1.0.0 épinglés). Pas d'installation d'extension ni de nouvelle dépendance npm. Le moteur tiers est isolé dans une iframe opaque allow-scripts sans accès au stockage MSS ; une CSP restreint les ressources, et le document n'entre pas dans le cache de la page d'accueil. Les fichiers moteur sont téléchargés sur le CDN, pas d'envoi de l'image à AudD ni de nouvelle API d'OCR distante. Cette dépendance CDN n'a pas pu être téléchargée/testée dans l'environnement de développement ; la validation réelle du chemin WASM reste indispensable.

La lecture acoustique demeure accessible dans « Secours audio · AudD » avec modes automatique et manuel, uniquement sur demande. Le premier refus AudD 902 crée un verrou persistant dans la table existante music_recognition_quota ; le GET indique provider-quota et les POST suivants sont refusés avant l'appel fournisseur. Les requêtes déjà parties en parallèle ne sont pas annulables. Aucun quota n'est réinitialisé. Uniquement si l'administrateur rétablit réellement le crédit AudD, changer la variable serveur facultative MSS_MUSIC_RECOGNITION_PROVIDER_RESET vers une nouvelle valeur alphanumérique simple ; ne pas le faire pendant l'essai épuisé. Le plafond de durée d'essai et les budgets MSS existants restent en place. Le premier 902 est toujours rapporté avec le diagnostic historique 502 ; les suivants sont 429. Les anciens clients restent compatibles avec la réponse serveur et la capture WAV P21.

Les métadonnées natives Windows/Android, YouTube, Plexamp, Bandcamp, Deezer grisé, le header compact, les autres menus, le stockage et la synchronisation sont préservés. Seul le suffixe « Reconnu » est retiré du champ artiste pour afficher exactement le nom récupéré.

## Vérification

- 16 suites Music Universal (P1–P22 présentes dans le ZIP), dont nouveau test P22 : analyse du titre, rejet de résultats ambigus, partage onglet, suivi au-delà de cinq lectures, lecture manuelle, pas de POST AudD, arrêt, absence de titre, résultats tardifs et indisponibilité du moteur simulés.
- P17 : erreur 902, verrou SQLite, absence d'appel supplémentaire et reset explicite ; autres erreurs et redirections conservées.
- 5 suites Bandcamp ; garde-fou musique ; 1476 géométries du header ; rendu TOPNAV ; HMR ; contrat navigation et connexion des comptes : réussis.
- TypeScript ciblé du lecteur OCR et du relais : réussi ; transpilation des fichiers React : réussie.
- Chromium : capture d'un vrai flux canvas synthétique, recadrage et transport vers l'adaptateur TextDetector simulé ; le recadrage PNG produit a également été lu par le véritable Tesseract CLI local (The Transplants - "Diamonds and Guns"). Worker blob opaque vérifié séparément dans Chromium. Cela ne valide pas le moteur Tesseract.js distant, ni la sélection d'un véritable onglet YouTube. La navigation réseau Chromium et les téléchargements npm/CDN sont bloqués dans l'environnement.
- Deux tests historiques TOPNAV échouent aux mêmes assertions sur V7(46) original : test-global-topnav-p1 et test-mss-music-topnav-p2 (avec résolveur TS local). Non modifiés. Le second test a besoin de la résolution d'imports TS sans extension pour atteindre son assertion historique.
- Build complet Vite non exécuté (dépendances indisponibles), aucune reconnaissance réelle AudD consommée, aucun déploiement réalisé ici.

Révision serveur attendue P22-V46 : /api/music/recognize. La révision du téléchargement Windows reste P20-V42, car son code n'est pas modifié dans P22. Ne pas traiter les tests simulés comme une validation en production.
