# P16 HF1 — Bandcamp : formulaire stable

Base : Darts-Counter-V7(66).zip + MSS_MUSIC_P16_BANDCAMP_PILOT_V62_P14.zip installé.

- Settings rend désormais directement AudioSettingsPanel, plutôt qu'un composant défini dans la fonction Settings (remontage de l'interface à chaque rendu parent).
- La sélection manuelle de Bandcamp n'est plus écrasée par une vérification d'authentification du même compte.
- Les champs restent en mémoire pendant les rafraîchissements du même compte. Un changement de compte confirmé, une déconnexion, la fermeture réelle du formulaire ou un rechargement complet efface la saisie. Les identifiants ne sont pas ajoutés aux sauvegardes. Une erreur de connexion ne vide plus le mot de passe, et un bouton Effacer la saisie permet de le supprimer.
- Aucune modification de Plex, YouTube, de l'API Bandcamp, ni de wrangler.toml.

## Installation
Extraire à la racine du projet V66 avec P16 installé, puis `npm run build` et déployer normalement.

## Tests
`node tools/test-mss-music-bandcamp-form-p16-hf1.mjs`
`node --experimental-strip-types tools/test-mss-music-bandcamp-p16.mjs`

Tests locaux : simulation des effets et assertions de source, tests API simulés P16, transpilation TSX. Pas de build Vite complet ni de test navigateur réel dans cet environnement.

Test manuel : Réglages > Audio > Comptes > Bandcamp ; coller l'identifiant ; ouvrir les réglages Bandcamp dans un autre onglet ; copier le mot de passe Subsonic dédié ; revenir à MSS ; vérifier l'onglet et le champ identifiant ; coller le mot de passe ; tester la connexion. Ne pas actualiser MSS pendant la saisie.
