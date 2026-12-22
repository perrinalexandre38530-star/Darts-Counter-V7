# MSS MUSIC CONNECT PC — P44 sur Darts-Counter-V7(105)
## Base et périmètre
Reparti du ZIP fourni Darts-Counter-V7(105), pas d'une ancienne version.
V92 (module 0.3.2) et Topnav P43 V99 (logo MSS et volume) déjà présents.
Intervention limitée à l'extension navigateur et à son adaptateur/diagnostic.
Aucun fichier Android/Windows natif, Topnav, audio, jeux, historique, stats,
organisations, OAuth, préférences globales ou synchronisation modifié.

## Module pilote 0.3.3
- Requêtes de liste d'onglets bornées à 800 ms ; chaque lecture à 1 600 ms.
  Un onglet bloqué ne retarde plus indéfiniment les autres.
- Réutilisation des injections encore en cours pour le même onglet/URL
  (bail de 10 s), sans mise en cache des morceaux. Les API d'injection ne
  permettent pas ici d'annuler effectivement la requête système déjà lancée.
- Sonde sans métadonnées indépendante de la lecture ; délai de 3 500 ms
  côté script de contenu. Réponse corrélée à l'identifiant initial.
- Le diagnostic timeout est distinct d'un onglet absent, inaccessible ou
  en pause. Le titre n'est pas conservé artificiellement après échec.
  Version réelle affichée au retour de la sonde ; 0.3.2 reste compatible.
- Aucun élargissement des permissions, pas de capture audio, pas de compte
  ni de nouveau scope, pas de changement Android. OFF reste sans lecture.

## Installation
1. Patch projet : extraire à la racine du projet V105 (à côté de package.json),
   remplacer uniquement les fichiers fournis en conservant les chemins.
2. ZIP autonome MSS_MUSIC_CONNECT_PC_0.3.3.zip : extraire dans
   C:\MSS\MusicConnect\ ou dans le dossier permanent déjà utilisé.
   Dans chrome://extensions (Chrome) ou edge://extensions (Edge), activer
   le mode développeur et charger C:\MSS\MusicConnect\chromium\
   (manifest.json doit être directement dans ce dossier).
   Si module déjà présent : écraser ses fichiers, cliquer Actualiser.
   Ne pas installer une deuxième copie. Recharger ensuite MSS hors partie.
3. StackBlitz : ouvrir l'aperçu dans un onglet distinct, cliquer l'extension,
   Relier MSS et vérifier ; ouvrir MSS et activer Détection automatique ON.
   YouTube/YouTube Music doit être ouvert dans le même navigateur/profil.
4. Tester lecture, pause, changement de titre, OFF/ON puis reprise.
   Vérifier v0.3.3 et le diagnostic dans le centre de contrôle.

## Vérifications
Tests exécutés sur Node 24, avec API navigateur/React simulées :
- node tools/test-music-pc-v105-p44.mjs (nouveau test : lecture, sondes,
  blocage, timeout, reprise, OFF, ancien protocole, priorité et sécurité) ;
- node tools/test-music-pc-v92.mjs ;
- node tools/test-music-topnav-p43-v99.mjs ;
- node tools/guard-mss-music-player.mjs ;
- node tools/test-navigation-music-route-contract-v1.mjs.
Syntaxe JS des extensions et TS du hook vérifiées.
Les suites P24/P25 historiques ont été adaptées aux timers et au numéro
de version, mais non exécutées ici : paquet TypeScript et dépendances
Vite absents. Compilation globale et test réel Chrome/Edge/StackBlitz
non effectués. Pas de publication en boutique. Le test utilisateur reste
nécessaire pour confirmer la stabilité PC en conditions réelles.
