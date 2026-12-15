# MUSIC CONNECT UNIVERSAL P11 — priorité du morceau reconnu

Base : Darts-Counter-V7(22), P10. Aucun changement de configuration Cloudflare,
ni de quotas, ni d'API musicale, ni des applications natives. YouTube reste actif,
Deezer grisé. Aucun changement des dimensions des headers.

## Correctif concret

Après autorisation effective de la capture (pas pendant le sélecteur d'onglet),
le suivi web obtient temporairement la priorité audio dans la navigation MSS.
Il libère l'ancien lecteur intégré et la file de lecture Bandcamp, suspend
l'ambiance MSS sans modifier sa préférence persistante, et réserve la topnav au
résultat reconnu, sans afficher un ancien morceau concurrent. L'ambiance peut
reprendre selon ses réglages à la fin du suivi. L'utilisateur peut effacer le
résultat manuel ou sélectionner/lancer volontairement une source interne pour
arrêter la reconnaissance. La source jouant dans un autre onglet n'est pas pilotée.
Le résultat manuel est un instantané temporaire, non une preuve de lecture active.

## Activation publique : reste indispensable

Le ZIP de référence ne déclare pas MSS_MUSIC_RECOGNITION_PUBLIC ni
MSS_DESKTOP_RELEASE_REPO dans wrangler.toml. Le secret serveur et les variables
peuvent exister dans un environnement Cloudflare distant, ce que cet audit local
ne permet pas de confirmer. Aucun secret ou accès Cloudflare/GitHub n'est inclus
ni utilisé par le patch.

- Une fois le budget et les conditions du fournisseur acceptés, créer/obtenir
  le jeton du projet sur https://dashboard.audd.io/ et le stocker uniquement dans
  le secret de production `MSS_AUDD_TOKEN` (Cloudflare Pages).
- Ajouter `MSS_MUSIC_RECOGNITION_PUBLIC = "true"` sous `[vars]` dans le
  wrangler.toml existant, puis déployer le frontend et les Pages Functions.
  Ne jamais mettre le jeton dans le code ou dans une variable VITE.
- Conserver les limites P10 (20 analyses/jour au total, 12/jour par IP,
  250 au total par défaut, cinq par session, intervalle ~60 secondes).
  Vérifier la limite de dépenses du fournisseur : ces quotas ne garantissent
  pas un coût nul. Aucun utilisateur ne doit fournir sa propre clé.
- Ouvrir https://multisports-scoring.pages.dev et tester via le centre de
  contrôle Music Connect Web. Le bouton Vérifier le service vérifie la
  configuration et les quotas. Une réponse ready ne prouve pas une reconnaissance.
  Choisir Détecter maintenant, partager l'onglet musical et son audio, vérifier le
  titre. Puis choisir Activer automatique et changer de morceau dans cet onglet.
  Après arrêt ou rechargement, le navigateur impose une nouvelle autorisation.

Vérifications de disponibilité publiques (GET, sans secret ni audio) :
- https://multisports-scoring.pages.dev/api/music/recognize
- https://multisports-scoring.pages.dev/api/music/desktop-download

Windows : conserver le workflow P7/P8 et la publication P10. L'opérateur doit
configurer le dépôt de distribution `MSS_DESKTOP_RELEASE_REPO`, autoriser la
publication du pilote (`MSS_DESKTOP_PUBLISH_PILOT=true` dans les variables du
dépôt) et obtenir une compilation Windows réussie. Le bouton public n'apparaît
qu'après vérification d'un EXE publié. Aucun EXE compilé dans P11. Aucun changement
Android ou Windows dans ce patch. Voir la documentation P10 pour les détails.

## Validation effectuée

Rendu React simulé avec piste reconnue en concurrence avec YouTube et Bandcamp,
P1–P6, P8–P10, Bandcamp P16.7, garde-fou musique : réussis. Les deux endpoints
publics n'ont pas pu être atteints depuis l'environnement de travail. Pas de
reconnaissance AudD réelle, build Vite complet, compilation Windows/Android ni
publication effectués. La validation finale se fait sur la page publique MSS.
