# AWENA ACADEMY — Guides PDF privés — P1 V30

## Installation
1. Décompresser le ZIP de patch à la racine du projet, en conservant les chemins src/, docs/, tools/.
2. Construire/déployer normalement le projet. Aucun PDF ni extrait de page acheté n'est inclus dans le patch public.
3. Décompresser séparément le ZIP privé MSS_AWENA_GUIDES_PRIVES_P1.zip **sur son appareil**, pas dans le dépôt Git, public/, dist/ ni sur Cloudflare.
4. Dans MSS, ouvrir Darts > Training > Academy > Apprendre (ou S'exercer) > GUIDES PDF.
5. IMPORTER : sélectionner les dix fichiers MSS_GUIDE_*.zip (ou les importer un à un). Attendre la confirmation. Le guide de 150 exercices est le plus volumineux (~90 Mo d'archive); prévoir de l'espace de stockage local supplémentaire.
6. Choisir le guide, parcourir ses chapitres, saisir le numéro de page, ou choisir directement l'un des exercices 1–150. Un clic sur la page agrandit l'image; les liens d'entraînement sous la page ouvrent les modules MSS existants.
7. PDF ↓ récupère le PDF original, identique octet pour octet au fichier acheté; PARTAGER PDF utilise la fonction native de partage si elle est disponible. Tester la sauvegarde PDF dans Android natif et PWA. RETIRER supprime la copie de cette bibliothèque, pas le fichier source.

## Architecture
- 10 guides / 315 pages, 150 exercices indexés.
- ZIPs privés par ouvrage, versions originales conservées, aperçus WebP 1160 px de large calculés à partir des PDF.
- Stockage IndexedDB isolé de l'historique et des sauvegardes MSS; pas de PDF dans localStorage; seuls la dernière page et le dernier guide y sont mémorisés.
- Stockage local à l'origine web et au navigateur/appareil : les autres navigateurs ou installations doivent importer à nouveau; les profils partageant le même navigateur partagent cette bibliothèque. En cas d'effacement du stockage, réimporter les archives.
- Contrôles de format, limites de taille, nombre de pages, signature PDF/WebP et transaction atomique.
- Technique ouvre directement posture, grip, visée, lancer, lâcher ou suivi; les exercices existants ouvrent leur fiche de Training Lab; accès Finish DO, Perfect Segments, Challenges, programmes, historique, diagnostic, Dartset et bilans.
- 331 associations page-outil; les associations générales sont complémentaires et non des clones exacts. La page 8 du guide principal présente une incohérence d'orientation du joueur; une précision MSS est affichée.
- Les illustrations Awena déjà validées apparaissent en complément des pages techniques. Les illustrations intégrées aux PDF restent originales en P1 : aucune substitution de personnage dans les 315 pages, aucun changement des textes/schémas. Il faut une phase graphique page par page, avec contrôle des repères, puis éventuellement des PDF adaptés téléchargeables séparément.
- Ne pas distribuer les ouvrages et adaptations à des tiers ou les publier avec MSS sans autorisation de l'éditeur couvrant ces usages. L'achat personnel ne prouve pas cette autorisation.

## Vérification
`node --experimental-strip-types tools/test-awena-private-guides.mjs`
Contrôle 10 guides, 315 pages, numéros 1–150, 331 associations, existence des identifiants de drills et des illustrations référencées. Les 10 archives privées ont été testées (CRC et comparaison SHA-256 du PDF source).
Le typecheck/build intégral et le test interactif Android/PC sont à effectuer dans le projet réel, les dépendances npm n'étant pas installées ici.
Pas de modification de moteur de jeu, de statistiques ou de stockage des matchs.
