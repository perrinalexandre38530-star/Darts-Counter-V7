# MSS MUSIC CONNECT — P13 — diagnostic public

Base : Darts-Counter-V7(24), P12 inclus.

## Constat réel (15 décembre 2026)

Requêtes GET publiques, sans extrait audio ni appel payant :
- https://multisports-scoring.pages.dev/api/music/recognize : `{"enabled":false,"provider":"AudD"}`.
- https://multisports-scoring.pages.dev/api/music/desktop-download : `{"available":false}`.
- https://api.github.com/repos/perrinalexandre38530-star/Darts-Counter-V7/releases?per_page=5 : liste vide.
Ces réponses ne comportent pas les diagnostics P10. Elles ne prouvent pas que la version locale est déployée. Le dernier workflow Windows consulté (49546217802) est réussi pour la compilation mais la publication a été ignorée. Pas de modification distante dans P13.

## Corrections

- Messages distincts pour une ancienne réponse serveur, une reconnaissance désactivée, une configuration absente, une erreur fournisseur, une limite de quota et une connexion interrompue.
- Délai client de 8 s pour le diagnostic, 25 s pour la requête de reconnaissance, lecture de la réponse JSON comprise. Une erreur arrête la capture, sans réessai payant automatique.
- Erreurs AudD HTTP et JSON uniformisées en 502 sans divulguer les détails fournisseur ; quota global journalier distingué du quota client. Les limites de dépenses P10 restent identiques.
- Diagnostic de téléchargement Windows adapté à l'ancienne réponse serveur.

## Activation réelle (administrateur MSS uniquement)

Intégrer P12/P13 à main et déployer les Pages Functions et le frontend. P12 déclenche la compilation/publication du pilote non signé sur le dépôt officiel, sous réserve de succès et de configuration GitHub. Aucun EXE n'est inclus.

Reconnaissance web : obtenir une clé AudD sur https://dashboard.audd.io, confirmer les conditions de traitement des extraits audio et les limites/coûts du fournisseur. Enregistrer `MSS_AUDD_TOKEN` comme secret Cloudflare Pages (production), jamais dans le frontend, puis configurer `MSS_MUSIC_RECOGNITION_PUBLIC = "true"` sous [vars] dans wrangler.toml et déployer. P13 ne change pas cette autorisation et ne consomme aucun crédit. La base D1 existante est réutilisable comme documenté dans P10. Limites P10 : 250 total, 20/jour global, 12/jour/client, 5/session ; reconnaissance approximativement toutes les 60 s pendant le suivi visible.

Contrôler les deux URL publiques ci-dessus. La reconnaissance doit retourner `enabled:true,status:"ready"` ; le téléchargement doit retourner `available:true,status:"ready"` avec un vrai EXE publié. Ces réponses ne valident pas encore la détection réelle.

Depuis la page MSS, ouvrir Music Connect Web, lancer une musique dans Chrome/Edge, choisir Détecter maintenant, partager l'onglet audio. Vérifier la piste en topnav ; tester ensuite le mode automatique et changer de titre. Une autorisation utilisateur est nécessaire après rechargement. Le web identifie un extrait, pas la session système. Pour le natif, télécharger le pilote depuis MSS après publication, puis tester le lecteur externe depuis MSS Desktop et l'APK Android. YouTube reste actif ; Deezer direct reste grisé.

## Tests exécutés

`node tools/test-music-universal-p9.mjs`, `node tools/test-music-universal-p10.mjs` et `node tools/test-music-universal-p13.mjs` : réussis dans un environnement isolé avec TypeScript global et Node 22. Cas P13 : anciennes réponses, refus fournisseur, quota, timeout, arrêt capture, réponse tardive, configuration modifiée, erreurs fournisseur non divulguées. Les requêtes payantes, la publication, la reconnaissance réelle et le build complet ne sont pas exécutés. Aucun changement de dimensions topnav, de sauvegardes, de synchronisation, de configuration Cloudflare ou de passerelle native.
