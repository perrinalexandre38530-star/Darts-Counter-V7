# CHALLENGE ONLINE P11

Base : Darts-Counter-V7(27).zip. Les 15 fichiers du P10 étaient absents ou identiques à leur état V7(26), ils sont réintégrés sans conflit.

- Navigation conservée en haut en portrait, défilement borné, grille et commandes adaptées aux petits écrans et au paysage.
- Catalogue : recherche insensible aux accents, suppression du sélecteur redondant, réinitialisation du filtre et bouton actualiser, état vide explicite.
- Classements : unité du règlement, protections contre les réponses tardives de détail et remise à zéro lors des changements de compte ou de filtre, remontage des défis lors du changement de compte.
- Test Python historique adapté au SQL P7.

## Installation
Si la migration P10 n’a pas encore été exécutée : `npx wrangler d1 execute multisports-challenge --remote --file=./cloudflare/challenge-online-p10.sql`. Aucun SQL nouveau pour P11. Déployer frontend et fonctions ensemble.

## Limites
Tests locaux SQLite et authentification simulée. Contrôle syntaxique TSX, pas de build complet ni de test visuel réel. Notifications push et effacement externe/R2 non couverts.
