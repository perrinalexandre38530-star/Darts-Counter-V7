# LIVE SPORTS MSS — V278 (base V7(80))

## Installation
1. Extraire le ZIP à la racine du projet, remplacer uniquement les fichiers livrés.
2. Appliquer **supabase/migrations/20261129193000_sport_identity_claims_v278.sql** sur le projet Supabase MSS (via le processus de migrations existant ou SQL Editor, une seule fois). Le fichier est transactionnel. Ne pas exécuter sur un projet différent. La migration ne modifie aucune table historique. Sans elle, le panneau refuse l'action et affiche une indisponibilité.
3. Build et redéploiement Cloudflare Pages (frontend + Functions), conserver le binding R2 et le secret FOOTBALL_DATA_API_KEY s'il est déjà configuré. Aucune nouvelle clé fournisseur n'est créée. Les années accessibles dépendent de l'abonnement football-data.org.
4. Tester la connexion de deux comptes de test distincts et les scénarios ci-dessous avant ouverture du service de validation.

## Identités sportives (P8, phase 1)
- PROFILES > MON PROFIL > Identités sportives officielles (compte connecté, session Supabase requise). Demande manuelle pour 14 disciplines et 20 organismes. Ce catalogue ne signifie pas que 20 fournisseurs de scores ou systèmes OAuth sont connectés.
- LIVE SPORTS > RÉSULTATS > JOUEURS (darts) > fiche d'un joueur avec identifiant fournisseur DartConnect, DartUP ou DartsAPI > demander le rattachement. Un ID est un identifiant de référence, pas une preuve d'identité. Les identités calculées sur le nom ne permettent pas la présélection.
- Les associations appartiennent au compte auth.users, jamais à un profil local. Les demandes, statuts, révocations et lectures sont serveur, sans sauvegarde localStorage ni autorisation à partir d'un rôle déclaré par le frontend. Les droits SQL sont explicites, RLS active, aucun accès direct anonyme ou authenticated aux tables. Pas de badge sur une demande pending. Unicité atomique du propriétaire vérifié par sport/fournisseur/ID canonique; les demandes concurrentes ne réservent pas l'identité. Limite de 5 demandes par compte sur 24h, 10 pending, et refus de nouvelles demandes si 20 identités déjà vérifiées. Pas de limitation IP ou protection contre la création massive de comptes à ce stade.
- Un utilisateur peut annuler/dissocier; un opérateur peut rejeter ou révoquer. Journal interne des transitions; le service_role n'est pas une identité nominative, le ticket de contrôle doit identifier le responsable dans le registre opérationnel séparé. Les lignes sont supprimées en cascade à la suppression du compte. Aucune pièce d'identité ne doit être déposée dans le formulaire. Prévoir politique de rétention des dossiers rejetés/révoqués avant mise en production.

### Validation administrative (pas d'auto-validation)
L'interface d'administration et le canal automatisé de preuve ne sont pas encore livrés. Ne pas ouvrir le service de validation sans procédure opérationnelle. Un opérateur autorisé doit vérifier indépendamment la maîtrise du compte MSS **et** celle du compte/licence officiel auprès d'une source fiable (contact officiel obtenu indépendamment, validation d'un responsable habilité ou preuve de connexion officielle). Une capture d'écran, un nom, une licence publique, une adresse fournie par le demandeur ou l'identifiant lui-même ne suffisent pas. En cas de doute, laisser pending ou rejeter. Vérifier les alias et la casse de l'identifiant canonique. Pour lier plusieurs fournisseurs, contrôler chacun séparément. Conserver un ticket opaque de contrôle, sans informations privées dans le champ review_ref.

Dans SQL Editor (opérateur autorisé uniquement), la file se consulte ainsi :
```sql
select id, account_id, sport, provider, external_id, player_name, created_at
from public.mss_sport_identity_claims where status='pending' order by created_at;
```
Après vérification indépendante seulement, appeler `public.mss_sport_identity_review` avec l'UUID de la demande, `verified`, la référence opaque du ticket, l'identifiant canonique confirmé exact, le nom sportif confirmé. Pour rejeter : décision `rejected` et ticket, sans les deux derniers paramètres. Pour révocation par opérateur : `revoked` et ticket. Les droits de cette fonction sont réservés au service_role et au propriétaire de la fonction; ne jamais exposer la clé service_role au client. Une contestation doit être traitée par un opérateur et revue indépendamment, jamais transférée automatiquement au premier demandeur. Pas de données statistiques officielles synchronisées dans les profils à ce stade (P9).

### Recette de sécurité sur environnement de test
- A et B déposent une demande pour le même ID fictif de test. Chacun ne voit que ses demandes. Les deux restent pending et aucun badge n'apparaît.
- En tant qu'utilisateur ordinaire, essayer la RPC review et une écriture directe : refus. Vérifier qu'une requête de mutation avec l'UUID attendu de l'autre compte est rejetée.
- Opérateur autorisé : valider A après contrôle; tenter de valider B pour la même identité : violation d'unicité, statut de B toujours pending. A dissocie; B n'est pas automatiquement validé. Tester le refus de révocation d'une demande d'autrui.
- Tester changement de compte, 6e demande sur 24h, absence de connexion, erreur réseau et absence de migration.
- Les tests livrés contrôlent statiquement les contraintes/permissions SQL, mais PostgreSQL/Supabase réel n'a pas été exécuté dans cet environnement.

## P4/P5/P6 — historique football
Le moteur générique interroge désormais directement football-data.org (si la clé existe) en plus des imports et archives MSS. Sans compétition : 7 jours récents (UTC), sauf année historique. Pour une compétition reconnue et pays compatible : saison courante ou, pour une année civile Y, saison Y puis Y-1 via curseur. Le filtre année conserve uniquement les matchs de l'année demandée. 12 codes pris en charge par l'allowlist existante. Seuls les scores FINISHED entiers non négatifs et complets sont ajoutés par ce nouveau chemin, y compris 0–0. Les autres sources existantes conservent leur comportement. Erreurs, quota et accès restreint sont indiqués. Pas de stockage permanent supplémentaire des réponses historiques ni d'exhaustivité garantie. Une recherche historique sans compétition utilise toujours les archives/imports MSS. Documentation fournisseur : https://docs.football-data.org/general/v4/competition.html ; https://docs.football-data.org/general/v4/ (dateTo exclusive).

## Tests locaux
`node tools/test-live-sport-identity-v278.mjs` : route Cloudflare avec fetch simulé, pagination de saisons, pays, 0–0, statuts, isolation des sports, source absente/restrictive, règles de sélection d'identité, contraintes SQL statiques et transpilation TS/TSX.
`node tools/test-live-score-coverage-v276.mjs` et `node tools/test-live-data-quality-v275.mjs` : réussis. Pas de build complet, typecheck global, rendu Android ni appel fournisseur authentifié. Aucun déploiement effectué.

## Suite
P3 : détails plus riches ; P4/P5 : connecteurs autorisés DartConnect/DartUP et autres sports, recherche historique ping-pong et découverte de compétitions ; P8 : interface d'administration sécurisée, preuve indépendante automatisable, signalement et contestation ; P9 : relier les résultats à partir d'identifiants vérifiés, distinguer statistiques officielles/locales ; P10 : agenda, notifications, Awena. Garder l'interface Live compacte.
