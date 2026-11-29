# LIVE SPORTS V279 — base Darts-Counter-V7(1).zip

## Installation
1. Extraire le patch différentiel à la racine, remplacer les fichiers livrés.
2. V278 doit être déjà appliquée. Sur le même projet Supabase, exécuter **uniquement** `supabase/migrations/20261129203000_sport_identity_review_v279.sql` (transaction). Ne pas relancer V278 si elle est installée. Ne pas modifier les clés publiques ni utiliser une clé service_role dans le frontend.
3. Dans SQL Editor (propriétaire du projet uniquement), après contrôle de l'identité de l'opérateur, relever l'UUID de son propre compte dans Authentication > Users. Autoriser explicitement cet UUID en remplaçant le placeholder ci-dessous :
```sql
insert into public.mss_sport_identity_operators(account_id, enabled)
values ('UUID_DU_COMPTE_OPERATEUR'::uuid, true)
on conflict (account_id) do update set enabled = true;
```
Pour retirer l'accès :
```sql
update public.mss_sport_identity_operators set enabled=false
where account_id='UUID_DU_COMPTE_OPERATEUR'::uuid;
```
4. Build et redéploiement du frontend et des Functions Cloudflare. Ne pas exposer TABLE_TENNIS_API_KEY ou DARTS_API_KEY au navigateur. Aucun nouveau secret n'est nécessaire.

## P8 — administration
PROFILES > MON PROFIL > Identités sportives officielles > Administration des identités sportives (visible seulement après vérification serveur). File filtrée par statut, 50 lignes par page. Seuls les opérateurs nommés dans la table privée peuvent consulter et décider. Impossible de valider/refuser/révoquer sa propre demande via cette interface. Les permissions de V278 restent en vigueur ; aucun accès direct aux tables pour les clients. Le contrôle d'autorisation est répété lors de chaque action. Une approbation exige un ticket opaque, le véritable identifiant canonique, le nom confirmé et l'attestation d'une preuve indépendante. Méthode et acteur enregistrés dans l'audit. L'index unique V278 empêche deux comptes de devenir propriétaires de la même identité. Une décision ne transfère jamais automatiquement l'identité. Aucune preuve n'est collectée automatiquement ; l'opérateur doit vérifier par un canal indépendant. Ne pas saisir d'informations privées dans le ticket. Le signalement, la contestation et les notifications ne sont pas encore implémentés.

Recette en environnement de test : comptes A, B et opérateur C ; A/B demandent la même identité. A/B ne peuvent pas lire la file ni appeler la RPC d'administration. C ne peut pas traiter son propre compte ; C peut traiter A après contrôle et ne peut pas approuver B tant que A est vérifié. Retirer C de la liste et vérifier le refus de toute action malgré une interface déjà ouverte. Vérifier journal et preuve, isolement des comptes, concurrence et annulation. Tester les demandes depuis deux comptes avant utilisation réelle. SQL non exécuté sur une instance de test dans l'environnement de création du patch.

## P9 — premiers résultats personnels
Sous chaque identité fléchettes vérifiée DartConnect/DartUP/DartsAPI : « Mes résultats officiels ». Appel à la recherche Darts avec `playerId` et fournisseur explicite. La recherche R2 v2, archives historiques, imports et fournisseurs filtrent par ID exact et source ; DartsAPI est interrogée directement par player_id, sans recherche approximative par nom. Un second contrôle côté client écarte les homonymes, les IDs absents, les autres fournisseurs et les scores incomplets. Aucun résultat n'est attribué à une identité pending. Les chiffres sont calculés sur les pages chargées, sans écriture dans l'historique MSS ni agrégation entre fournisseurs. Les archives sans ID restent exclues. Aucun rapprochement de joueurs d'autres sports n'est activé. Les résultats publics ne deviennent pas des données privées par l'ajout du filtre playerId.

## P4/P5/P6 — résultats
Recherche historique ping-pong : nom exact d'une compétition et année, utilisation du connecteur Table Tennis API déjà présent ; résolution d'une seule édition non ambiguë, conversion de scores finaux complets seulement, exclusion des matchs d'une autre édition, des scores nuls au sens absent, des booléens et des égalités. Un score 3–0 reste valide. Aucun pays/niveau inventé : si le filtre pays/niveau est actif et que ces métadonnées ne sont pas fournies par ce chemin, ces résultats n'apparaissent pas. Réponse fournisseur plafonnée par l'adaptateur existant (3000 lignes), pas de pagination externe supplémentaire. Aucun accès fournisseur supplémentaire ni nouvelle licence obtenue. Correction d'une référence football hors portée dans la route darts V278. Conservation des imports, archives et parcours football.

## Tests
- `node tools/test-live-sport-identity-v279.mjs` : route darts, ID exact, alias/homonymes, identité pending, isolation des fournisseurs, filtre archive, historique ping-pong simulé, scores complets et garde-fous SQL statiques.
- `node tools/test-live-sport-identity-v278.mjs`, `node tools/test-live-score-coverage-v276.mjs`, `node tools/test-live-data-quality-v275.mjs` : réussis.
- Pas de build complet, typecheck global, tests SQL dynamiques, rendu Android ou appels API authentifiés. Déploiement à effectuer par l'opérateur.
