# UNIVERSAL P15 — signal audio et retour visible (V7(27))

Sur les captures, Chrome partageait dashboard.audd.io, pas l'onglet musical. Le contrôle public GET /api/music/recognize a ensuite retourné enabled=true, status=ready ; ce contrôle n'appelle pas AudD et ne valide pas le token. Le téléchargement Windows est encore indisponible.

P15 vérifie localement le signal du flux audio autorisé au cours des 10 secondes de capture. Au moins 20 mesures et un niveau RMS maximal inférieur à 0,001 (environ -60 dBFS) sont nécessaires pour conclure à un signal silencieux. Si le vumètre n'est pas disponible ou ne fournit pas assez de mesures, la capture suit le comportement précédent. En cas de silence mesuré : aucune requête AudD, mode manuel terminé, mode automatique retente une capture après 15 s, dans la limite de durée déjà existante. Les ressources du vumètre sont libérées à la fin ou à l'annulation. Le signal n'est pas rediffusé localement, aucun nouveau partage n'est autorisé sans geste utilisateur.

Le panneau précise la source à sélectionner. La topnav affiche le statut du suivi tant qu'il est actif sans morceau identifié. La limite existante de 5 envois par session et les plafonds serveur sont inchangés. Le libellé de version de la topnav passe à P15.

Test public : arrêter le partage AudD, lancer un morceau dans YouTube, activer le mode manuel ou automatique dans MSS, sélectionner précisément l'onglet YouTube avec audio, revenir dans MSS. Vérifier le résultat en haut. En automatique, tester un changement de morceau. L'essai AudD expire le 28/12/2026 ; P14 coupe le service à 00h UTC. Ne pas publier de token ni souscrire d'offre sans décision du propriétaire.

Tests Node 22 exécutés : P8, P9, P10, P13 (nouveaux scénarios silence manuel/auto), P15 (signal, silence, mesure insuffisante, Web Audio absent, annulation). Simulations uniquement, aucun appel de reconnaissance réel ni build global. Pas de modification serveur, Windows, Android, sauvegardes, synchro, ni de dimensions de topnav.
