# MSS MATCH CONNECT P4 — base ZIP 59

## Ce qui change
- 33 sources nommées + Autre, utilisables pour les identifiants déclarés et le format portable MSS. `Compteur de fléchettes` est une désignation générique à préciser avant toute activation partenaire ; Dartz et Dartz X01 sont distincts. Aucune source supplémentaire n'est déclarée réellement connectée sans configuration.
- Une action Historique sur le compte autorisé récupère une page de matchs, vérifie l'identité auprès du fournisseur, ignore les résultats non terminés/non X01 legs, les entrées invalides et les doublons de page, et permet d'exporter chaque résultat au format MSS v1. Le fichier est réimportable dans le formulaire tournoi existant avec validation administrateur. Pas d'enregistrement automatique dans les statistiques ni de déduplication globale (P5/P6). La provenance du fichier importé reste déclarée/non vérifiée côté tournoi : un JSON téléchargé est modifiable.
- Renouvellement du jeton à proximité de son expiration connue, conservation des refresh tokens si le fournisseur ne les remplace pas, chiffrement serveur P3, verrou temporaire par compte pour éviter les rotations concurrentes. Si la date d'expiration est absente ou qu'un jeton est révoqué prématurément, une nouvelle autorisation peut être nécessaire ; pas de retry automatique à un HTTP 401. Aucune collecte de mot de passe.

## Déploiement
1. La migration P3 doit être appliquée (sur la capture fournie : réussite SQL). Appliquer ensuite seulement `supabase/migrations/20261207100000_match_connect_history_p4.sql` dans le SQL Editor. Elle élargit la contrainte provider et ajoute deux colonnes de verrou, sans effacer les comptes existants.
2. Redéployer la fonction complète `match-connect` (index.ts, core.ts, history.ts) avec `supabase functions deploy match-connect --no-verify-jwt`. Les actions POST gardent le contrôle JWT dans le code ; le callback GET reste public et protégé par state/PKCE. Conserver les secrets P3 existants, ne pas régénérer la clé de chiffrement si des jetons existent.
3. Après obtention d'un accès partenaire officiel et d'une documentation de l'API, définir le secret serveur `MSS_MC_<PROVIDER>_HISTORY` (nom stable du provider en majuscules, par ex. `MSS_MC_DARTCOUNTER_HISTORY`). Les URL ci-dessous sont fictives, ne pas les utiliser en production. Nécessite aussi le secret OAuth P3 correspondant. Les réponses attendues sont des objets JSON, les curseurs doivent être opaques, non secrets et non des liens à suivre. La pagination ne suit jamais une URL fournie par l'utilisateur ou le fournisseur ; seul le paramètre de l'URL configurée est modifié. Les résultats sont demandés par l'utilisateur, pas en tâche de fond.

```json
{
  "partnerApproved": true,
  "readOnly": true,
  "url": "https://provider.example/me/matches",
  "itemsField": "data.matches",
  "cursorField": "data.next",
  "cursorParam": "cursor",
  "limitParam": "limit",
  "sinceParam": "since"
}
```

Cette configuration attend des objets `mss.match.v1` (X01 terminé en legs, deux joueurs avec identifiants externes). Le fournisseur est fixé côté serveur. Si l'API partenaire renvoie un format différent, ajouter un mapping de chemins JSON, uniquement après avoir vérifié leur sens dans la documentation :

```json
{"id":"matchId","status":"state","mode":"game","unit":"scoreUnit","players":"participants","playerId":"id","playerName":"nickname","playerScore":"wins","playerVisits":"visits","playerFastestLeg":"fastestLeg","legs":"legs"}
```

Ce mapping est la valeur de `mapping` dans le secret HISTORY. Les valeurs attendues de mode, status et unit restent `x01`, `finished` et `legs` : les API à codes différents nécessitent un adaptateur dédié. Le champ facultatif `legs` doit déjà avoir la structure MSS (winnerIndex et players dans le même ordre). Un score numérique entier est exigé ; pas de conversion arbitraire des formats. Le filtre `since` est disponible côté serveur si configuré, pas encore proposé dans l'interface. La page est limitée à 100 entrées maximum, demande 20 si `limitParam` existe, réponses limitées à 1 Mo. Le premier écran de l'historique ne montre que la page courante. Les utilisateurs doivent respecter les règles d'accès du fournisseur et les droits des adversaires.

## Recette et limites
- Exécuter `node --experimental-strip-types tools/test-match-connect-p4.ts`, puis les tests P1, P3 et P31. Tests locaux sur données fictives ; pas de connexion partenaire réelle, pas de test de charge ou de déploiement. La migration SQL et le verrou doivent être testés sur un projet de test avec concurrence réelle et déconnexion en cours de synchronisation.
- L'export est implémenté par téléchargement navigateur ; vérifier sur Android natif et iOS avant publication.
- L'interface masque par défaut les sources non configurées (sauf DartCounter) mais permet de les afficher toutes. La liste d'identifiants déclarés reste complète.
- La capture Supabase indique aussi un avertissement de quota : vérifier la consommation et la disponibilité du projet avant de multiplier les appels. Aucun passage automatique à une offre payante.
- P5 : import persistant des matchs personnels, idempotence globale, agrégation sans double comptage. P6 : rapprochement tournoi et validation.
