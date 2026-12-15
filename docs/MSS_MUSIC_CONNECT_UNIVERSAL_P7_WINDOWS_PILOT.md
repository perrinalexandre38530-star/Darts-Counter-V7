# UNIVERSAL P7 — Validation du pilote Windows 0.2.3
Base : Darts-Counter-V7(18). Extraire ce patch à la racine du dépôt. Le contenu ne comprend aucun EXE compilé.

## Étape prioritaire : premier installateur réel
1. Intégrer le patch. Mettre à jour la version web officielle (le pilote charge `https://multisports-scoring.pages.dev/`). Ne pas réinitialiser les données de Chrome.
2. Pousser les modifications dans GitHub sur une branche de test `mss-desktop-p7`. Le workflow se déclenche sur les modifications Windows de cette branche. Sinon Actions > MSS Desktop Windows (pilot) > Run workflow, choisir la branche qui contient le patch (le lancement manuel suppose que le workflow existe sur la branche par défaut).
3. Si succès, ouvrir le run et télécharger `MSS-Desktop-Windows-pilot-x64` dans Artifacts. Décompresser. Contenu attendu : setup EXE, SHA256SUMS.txt, BUILD-INFO.txt et Cargo.lock. Vérifier le SHA256 (`Get-FileHash -Algorithm SHA256 <chemin-exe>`) et conserver le lock du build réussi. Installer uniquement le pilote de confiance ; il n'est pas signé, ne pas contourner SmartScreen en cas de doute. Aucun téléchargement public ni mise à jour automatique n'est activé.
4. Si échec, récupérer `MSS-Desktop-Windows-build-log` et consulter le premier message d'erreur dans le journal GitHub Actions. Ne pas installer un ancien EXE. Le fichier Cargo.lock est généré s'il est absent ; s'il existe mais n'est plus cohérent, le build échoue avant empaquetage et il faudra revoir la résolution des dépendances.

Alternative développeur sur Windows (Rust MSVC stable, C++ Build Tools, WebView2, PowerShell et Tauri CLI installés selon les prérequis officiels) : depuis la racine, `./desktop/windows/build-pilot.ps1 -InstallTauriCli`. Sans l'option, le script réutilise la CLI déjà installée. Les utilisateurs finaux n'auront pas besoin de ces outils. Résultats dans `desktop/windows/pilot-output/`.

## Test d'acceptation
- Lance MSS Desktop via l'application Windows installée, pas le site dans Chrome ni la PWA. Ouvre le centre de contrôle > Music Connect Universal > Activer. Déplie Diagnostic Windows.
- Démarre YouTube dans Chrome avec lecture active (pas pause), vérifie si Windows affiche le morceau dans ses commandes multimédias, puis reviens dans MSS Desktop.
- Vérifie le titre, artiste, pochette (si fournie), changement de morceau, pause et reprise, basculement vers un autre lecteur, arrêt de l'ambiance MSS et commandes disponibles. Désactive la détection : les données doivent disparaître. Au redémarrage du pilote, la détection doit rester désactivée par défaut.
- Diagnostic : passerelle indisponible = environnement web/ancien shell ou échec de handshake ; service indisponible = appel natif en échec ; service disponible mais zéro session = aucune session compatible retenue ; titre non fourni = session sans titre ou absence de session. Le bloc ne collecte ni n'envoie d'historique, de noms de pistes supplémentaires ou d'identifiants de compte.
- Vérifier connexion MSS/OAuth, synchronisation des données et commandes existantes dans le WebView2. Ce stockage est distinct de Chrome. Ne pas migrer ou supprimer de données avant validation. Une connexion Google en WebView2 peut nécessiter un travail spécifique.

## Changements et limites
- Ajout des types de retour explicites des workers Rust pour éviter l'ambiguïté d'inférence des erreurs ; validation réelle par cargo check sur Windows.
- Compilation CI : check et tests Rust avant build NSIS, contrôle d'un nouvel installateur, empreinte SHA256, informations de build et journal même si échec. Aucun déploiement public automatique. La chaîne Tauri reste version majeure 2 ; premier lock à obtenir sur Windows.
- Diagnostic repliable Windows dans le centre de contrôle. Topnav inchangée. YouTube actif, Deezer direct grisé. Android, sauvegardes, comptes, synchronisation et Cloudflare inchangés.
- Tests exécutés localement : UNIVERSAL P1 à P6 (adaptateurs simulés et 49 + 144 scénarios Java), garde-fou musique, rendu simulé topnav et Bandcamp P16.7. Ni Rust/Windows, ni PowerShell natif, ni EXE, ni build Vite complet exécutés ici. La réception réelle des métadonnées n'est pas encore confirmée.
