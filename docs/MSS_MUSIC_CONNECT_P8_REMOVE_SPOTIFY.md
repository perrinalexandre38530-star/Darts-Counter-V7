# P8 — Retrait de Spotify
Base : V49 + P7-HF4, confirmé fonctionnel par le test utilisateur.

- Spotify retiré de la liste des sources (réglages et tournoi), du client OAuth, du serveur Pages et du proxy Vite.
- Les anciennes sélections Spotify reviennent sur MSS ; les autres préférences sont conservées.
- Le mécanisme de validation YouTube HF4, son Client ID et son verrou pilote sont préservés. Plex Home, TIDAL, Deezer et musique MSS conservés.
- Aucun changement des sauvegardes, profils, Google Drive, ou callback OAuth partagé par TIDAL.
- Les anciens tests spécifiques à Spotify ont été remplacés par des assertions de retrait, les autres assertions sont conservées.

Installation : extraire à la racine du projet V49 + HF4, redémarrer Vite et déployer sur Cloudflare.
Tests : 12 suites ciblées réussies sous Node 22.16.0, et vérification de syntaxe TS/TSX. Build complet et test OAuth réel non exécutés.
L’application Spotify créée sur le portail développeur n’est pas supprimée par ce patch ; abandonner la demande Business suffit.
