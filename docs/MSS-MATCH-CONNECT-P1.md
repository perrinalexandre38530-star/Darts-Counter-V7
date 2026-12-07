# MSS MATCH CONNECT — P1 (base ZIP 56)

## Utilisation
- PROFILS > MON PROFIL > MSS MATCH CONNECT : enregistrer un identifiant externe déclaré (DartCounter proposé en premier). Stockage via les informations privées du profil MSS existant. Ce n'est pas une authentification OAuth ; aucun mot de passe n'est demandé. Synchronisation cloud non vérifiée.
- COMPÉTITIONS > TOURNOI > ADMIN > éditer une rencontre X01 > MSS MATCH CONNECT : charger un fichier JSON ou coller son contenu ; vérifier les adversaires, règles, résultats et statistiques ; valider avec le bouton habituel. Aucun résultat n'est soumis automatiquement.
- L'import prend en charge les matchs X01 terminés en legs, au BO attendu, avec le BO effectif par rencontre (poules, phases finales et consolante) et rejet des formats en sets explicitement configurés. Les matchs en sets et résultats chronométrés incomplets ne sont pas pris en charge. La provenance est déclarative ; contrôle des doublons limité au tournoi courant. Pour éviter de dupliquer l'historique, ne remplace pas un résultat déjà lié à une autre partie.

## Contrat JSON portable (exemple fictif, pas un export DartCounter natif)
```json
{"schema":"mss.match.v1","sport":"darts","mode":"x01","status":"finished","scoreUnit":"legs","provider":"dartcounter","externalMatchId":"example-01","players":[{"name":"NICO","externalUserId":"nico-example","score":3},{"name":"THOMAS","externalUserId":"thomas-example","score":1}]}
```
Champs facultatifs dans `players` : `fastestLeg` (nombre de fléchettes), `visits` (tableau des points par volée), `externalUserId`. Le tableau facultatif `legs` contient des objets avec `winnerIndex` (0/1) et `players` (même ordre que le tableau principal), chaque entrée contenant éventuellement `visits` et `darts`. Ne pas combiner volées globales et volées par leg. L'identification utilise l'identifiant déclaré lorsque disponible des deux côtés, sinon le nom. Le format ne porte pas encore toutes les statistiques natives ni les règles de départ/fin ; vérification humaine indispensable. Les logs partiels restent partiels.

## Vérification
`node --experimental-strip-types tools/test-match-connect-p1.ts`

## Étape suivante
Accès fournisseur autorisé, OAuth en lecture seule et stockage serveur sécurisé des tokens, adaptateurs de formats natifs, lien tournoi/joueur vérifié, déduplication globale, synchronisation des matchs terminés, portail invité puis LIVE. Aucun appel à une API privée DartCounter n'est ajouté par ce patch.
