# MSS AI VIDEO STUDIO — P1
Module autonome à déposer à la racine du projet MSS (dossier `tools/`). Ne remplace aucun fichier existant. Aucun appel réseau, aucun compte ni abonnement.

## Windows
- Installer Python 3.10+ avec Tcl/Tk (installation standard), et FFmpeg avec libx264 et drawtext dans le PATH. Si besoin : `winget install Gyan.FFmpeg`, puis rouvrir le terminal. Vérifier `ffmpeg -version` et `py -3 --version`.
- Double-cliquer `LANCER_STUDIO.bat`. Ajouter les images autorisées (affiches, logo, captures d'écran), modifier la durée et la légende de chaque scène avec Appliquer, réordonner, choisir le format et éventuellement une musique dont vous détenez les droits. Exporter vers un nouveau fichier MP4.
- Les fichiers source ne sont pas modifiés. Le rendu se fait localement sur CPU. Les images sont ajustées sans déformation, avec bandes si nécessaire. Les scènes sont assemblées par coupes simples. Les légendes sont facultatives. La musique est facultative, bouclée si nécessaire, avec fondu final et volume par défaut de 30 %.
- Enregistrer un projet JSON pour le reprendre ou le transmettre au robot (les chemins doivent rester accessibles).

## CLI (future intégration robot)
`python studio.py exemple.json sortie.mp4`
Le JSON accepte les champs `format` (9:16, 16:9, 1:1), `scenes` (image, seconds, caption), `music`, `music_volume` (0–1) et `font` (police TTF facultative, CLI). Chemins relatifs au projet JSON. Aucun écrasement d'une sortie existante. Code retour 0 en cas de réussite, 1 en cas d'erreur de rendu.

## Périmètre et limites
P1 : montage d'images fixes, légendes, bande sonore, interface locale et CLI. Pas encore de génération vidéo IA, de voix off, de traduction automatique, de transitions animées ni de publication. Les écritures complexes ou CJK peuvent nécessiter une police adaptée et un moteur FFmpeg doté du shaping approprié ; validation visuelle nécessaire. L'interface est un outil autonome provisoire, pas encore la charte graphique de l'application MSS. Ne contient aucun visuel officiel (archive source MSS non fournie).
