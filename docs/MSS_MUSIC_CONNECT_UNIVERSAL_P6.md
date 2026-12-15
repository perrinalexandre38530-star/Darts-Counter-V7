# MSS Music Connect Universal P6 — commandes natives

Base : Darts-Counter-V7(17). Desktop : 0.2.2. Sources uniquement ; aucun EXE ou APK compilé.

Le centre de contrôle propose précédent, lecture/pause, suivant et arrêt. Les boutons non pris en charge sont désactivés. Les anciens adaptateurs ne renvoyant pas track.actions restent compatibles pour les métadonnées. Topnav inchangée.

Android : PlaybackState.getActions() et MediaController.TransportControls. L'envoi ne garantit pas l'exécution par le lecteur ; le prochain snapshot reflète son état réel. Windows : capacités GSMTC et opérations Try*Async. Un résultat négatif est traité comme un refus. Le verrou natif peut refuser une commande pendant une lecture de métadonnées ; réessayer manuellement après vérification de l'état. Aucune répétition automatique. Une opération déjà transmise ne peut pas être annulée rétroactivement.

Le ciblage se fait par identifiant de source affiché, avec nouvelle vérification native de l'autorisation, de la présence et des capacités du lecteur. Plusieurs sessions avec le même identifiant : commandes désactivées/refusées, suivi des métadonnées conservé. Pas de capture audio, de réseau ou de stockage des morceaux. Windows conserve la restriction à l'origine MSS et le consentement en mémoire. Android conserve l'autorisation système existante. YouTube actif, Deezer grisé pour la connexion directe.

## Validation
Sur la racine du projet après installation des dépendances : node tools/test-music-universal-p6.mjs ; node tools/guard-mss-music-player.mjs.
Tests P1–P6, Bandcamp P16.4–P16.7 et smoke test topnav P4.1 exécutés sous Linux avec ponts simulés. Tests P3/P4 adaptés au nouveau contrat de commandes, sans supprimer les vérifications d'origine ou d'absence de réseau.

Non exécutés : build Vite complet, compilation Android/Windows et lecture réelle. Windows : compiler avec le workflow Windows existant, déployer la version web actualisée, ouvrir MSS Desktop 0.2.2, activer Music Connect, lancer un lecteur externe puis vérifier les boutons. Android : reconstruire l'APK, autoriser l'accès aux notifications, puis faire le même test. Vérifier également l'absence de commande lorsque la session disparaît, l'autorisation est révoquée ou plusieurs sessions partagent le même identifiant.

La version web/PWA seule ne peut pas contrôler les autres applications. La passerelle ne fournit pas les playlists ou le flux audio des services externes.
