# AWENA MATCH SCAN — P7A (ZIP 92(2))

## Installation
Remplacer uniquement les fichiers du patch dans le ZIP de référence 92(2). Publier le frontend et les Cloudflare Pages Functions. Aucun changement Supabase, aucune migration, aucun secret supplémentaire. Les QR invités utilisent toujours la publication R2 existante et les clés privées par rencontre.

## Organisateur
Dans la feuille de match, onglet Photos / Scan (ou éditeur de résultat), ajouter des captures depuis la galerie (six à la fois), sélectionner jusqu'à six preuves locales ou cloud et lancer « ANALYSER LA SÉLECTION ». La lecture OCR utilise le moteur Tesseract déjà présent, sur le navigateur ; son premier chargement nécessite le réseau. La reconnaissance n'est pas un accès aux API DartCounter/Dartsmind. Confirmer l'ordre des joueurs, le format et les valeurs. En cas de conflit, choisir le score ou consulter les captures individuellement. Les legs numérotés identiques sont dédupliqués ; les legs contradictoires, non numérotés et après une lacune ne sont pas préremplis. Ne jamais additionner des volées issues d'écrans qui se chevauchent. L'inversion A/B, la correction, l'ajout et le retrait des legs sont disponibles. Le bouton de transfert ne valide pas le résultat du tournoi.

## Joueur invité
Scanner son QR privé et saisir le résultat ou joindre un JSON MSS v1. Joindre jusqu'à trois captures facultatives. Compression JPEG sur le téléphone, 1600 px maximum et 200 000 caractères base64 maximum par preuve (environ 150 Ko binaires). Une requête est limitée à 700 000 octets. Les preuves sont stockées dans la proposition privée R2, hors historique et hors publication spectateur. Le propriétaire du tournoi peut consulter, télécharger, lancer l'OCR indicatif et supprimer les preuves sans supprimer le score. Les preuves invitées peuvent être téléchargées et ajoutées à Photos / Scan pour une saisie éditable ; l'OCR dans la liste des propositions ne modifie pas les données déclarées ni leur provenance. Les anciennes propositions sans photo restent compatibles. Ne transmettre aucune information personnelle inutile. Pas de purge automatique des preuves à ce stade.

## Limites
OCR générique sur texte imprimé et tableaux simples ; pas de reconnaissance garantie des mises en page propriétaires, des statistiques agrégées (moyenne/checkout) ou de l'écriture manuscrite. Aucune IA distante ou API partenaire nouvelle. Le rapprochement automatique entre écrans dont l'ordre des adversaires diffère n'est pas fourni : l'utilisateur doit vérifier. Les photos invitées ne sont pas fusionnées automatiquement dans l'historique canonique. Les tests de serveur utilisent R2 simulé ; tester sur téléphone et en production après publication.

## Tests
Après npm ci : `node tools/run-ts-regressions.mjs --only tools/test-match-connect-p7.ts`. Tests existants P6B/P6D et Photos/OCR/CSV à conserver.
