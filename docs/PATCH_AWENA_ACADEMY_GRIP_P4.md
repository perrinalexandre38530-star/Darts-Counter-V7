# AWENA ACADEMY — GRIP P4

Base : `Darts-Counter-V7(40).zip`. Les sept fichiers livrés en P3 ont été retrouvés à l'identique dans la base. Les huit illustrations STANCE, le moteur de score et les anciennes leçons restent intacts.

## Installation
Extraire à la racine du projet en acceptant le remplacement des deux fichiers communs : `TrainingAwenaAcademy.tsx` et `academyStance.css`. Les autres fichiers sont nouveaux. Ne pas supprimer le dossier stance.

## Parcours
- APPRENDRE / catalogue : GRIP · GUIDE 3D, six étapes, six questions et exercices à valider.
- S’EXERCER : GRIP · ATELIER, 27 fléchettes déclarées, trois blocs (contact, pression, régularité).
- PROGRÈS / BILAN : GRIP · MON BILAN, conseil selon la difficulté et douze dernières séances.
- Voix Awena, miroir droitier/gaucher, reprise d'une séance, confirmation d'abandon, avertissement et nouvelle tentative d'enregistrement en cas d'erreur de stockage de l'atelier.
- Les illustrations sont des exemples et ne prescrivent ni un nombre de doigts ni un angle universel. Cinq nouveaux visuels découpés sans texte ; sixième visuel recadré en 570 × 570 depuis le portrait original Awena STANCE 08 : pointe à gauche dans le sens du regard, ailettes vers le visage. Le panneau erroné du montage n’est pas utilisé. V7(40) ne contient pas encore le GRIP : ce ZIP livre le P4 complet.
- Le rail de navigation tient sur une ligne de trois entrées : STANCE, GRIP, CATALOGUE. Les contenus restent en fenêtre flottante.

## Données
Clés propres au profil : `mss_academy_grip_v1:<id>` et `mss_academy_grip_practice_v1:<id>`. Le GRIP réutilise les réducteurs purs du P3 (trois blocs, trois volées), mais aucune écriture n'utilise les clés STANCE. Stockage local uniquement ; pas de caméra, de scoring ou de synchronisation ajoutée. Les 6 mini-leçons et questions GRIP restent un parcours indépendant du catalogue historique.

## Contrôles
- Vérification visuelle des six WebP et des chemins du patch.
- Tests automatisés : voir les résultats communiqués avec le ZIP.
- Build complet Vite et rendu sur appareil non exécutés.
