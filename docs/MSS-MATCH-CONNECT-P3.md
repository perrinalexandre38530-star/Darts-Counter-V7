# MSS MATCH CONNECT — P3 · base Darts-Counter-V7(58)

## Portée
P3 ajoute un **socle OAuth 2.0 Authorization Code + PKCE S256** avec stockage serveur et vérification de l’identité externe. Il n’active aucun fournisseur par défaut. DartCounter est affiché en premier, mais aucune API non documentée, aucun faux jeton et aucun identifiant de test ne sont utilisés en production. L'import JSON, photos/OCR, CSV et les règles de tournoi existantes ne sont pas modifiés.

Dans PROFILS > MON PROFIL > MSS MATCH CONNECT, le bloc Connexions autorisées est réservé au profil lié au compte MSS connecté. Cliquer sur Vérifier les connecteurs disponibles (pas de requête automatique au démarrage). Un compte Supabase public actif correspondant à l'identifiant MSS est requis ; les comptes NAS seuls ne sont pas encore pris en charge par P3. Les identifiants déclarés de P2 restent disponibles hors ligne. Une fois autorisé, le fournisseur doit retourner un identifiant depuis son endpoint d'identité ; le joueur peut alors copier cet identifiant dans son profil après confirmation si nécessaire. L'identifiant copié n'est pas une preuve d'autorisation en lui-même : le statut vérifié reste côté serveur.

## Mise en service (administrateur du projet Supabase MSS)
1. Appliquer uniquement la migration `supabase/migrations/20261207090000_match_connect_oauth_p3.sql` via le SQL Editor ou le processus de migration existant. Ne pas appliquer aveuglément d'anciennes migrations déjà en production.
2. Configurer les secrets de la fonction Edge (jamais dans VITE_*, un ZIP, un profil ou le code source). Générer une clé aléatoire **32 octets** en base64url : `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. La conserver dans les secrets serveur ; la rotation nécessite une migration des données ou une nouvelle autorisation. `MSS_MC_ENCRYPTION_KEY` = cette clé.
3. Configurer `MSS_MC_CALLBACK_URL` avec l'URL HTTPS publique exacte `https://<project-ref>.supabase.co/functions/v1/match-connect/callback` ; déclarer cette même URL chez le fournisseur partenaire. L'URL doit finir par `/match-connect/callback`, sans query ni fragment.
4. Déployer la fonction : `supabase functions deploy match-connect --no-verify-jwt` sur le projet MSS lié. **La désactivation du contrôle JWT de la passerelle ne rend pas les actions utilisateur publiques** : le callback GET n'a pas de JWT, les actions POST vérifient le JWT via `auth.getUser`, puis l'identité MSS. Seule la clé service_role accède à la table, protégée par RLS ; ne jamais donner cette clé au client. Les secrets Supabase URL et service_role sont fournis par l'environnement Edge.
5. Seulement après accord écrit du fournisseur et obtention des paramètres officiels, créer le secret `MSS_MC_DARTCOUNTER_OAUTH` (ou `MSS_MC_DARTSMIND_OAUTH`, etc.). Format exemple fictif, **ne pas déployer ces URL** :

```json
{
  "partnerApproved": true,
  "readOnly": true,
  "authorizeUrl": "https://provider.example/oauth/authorize",
  "tokenUrl": "https://provider.example/oauth/token",
  "identityUrl": "https://provider.example/me",
  "clientId": "<official-client-id>",
  "clientSecret": "<official-client-secret>",
  "scope": "<official-read-only-scopes>",
  "identityIdField": "user.id",
  "identityNameField": "user.name",
  "tokenAuth": "basic"
}
```

Les champs d'identité sont des chemins JSON de l'API autorisée. `tokenAuth` accepte `basic` ou `body` ; le fournisseur doit accepter PKCE S256, un access token Bearer et un endpoint d'identité JSON. Le paramètre `readOnly` est une attestation administrateur, pas une vérification automatique des scopes officiels : contrôler leur signification et limiter les droits aux besoins MSS. Tout autre protocole nécessite un adaptateur dédié. Ne jamais activer sur la seule base d'une API privée ou d'un mot de passe utilisateur. Les secrets sont fixés côté serveur, les URL ne sont pas acceptées du client.

## Sécurité / limites
- State aléatoire de 256 bits, stocké sous forme de SHA-256, valable 10 min, consommé par une mise à jour atomique. Un callback périmé, répété ou remplacé ne peut pas finaliser une nouvelle connexion.
- PKCE S256 ; vérificateur et jetons chiffrés AES-GCM avec IV aléatoire et contexte propriétaire/fournisseur/tentative. Aucune clé ni jeton externe dans les données de profil ou la réponse de statut.
- Table privée par propriétaire MSS et fournisseur ; suppression en cascade lors de la suppression du compte Auth. Unicité de l'identité externe connectée pour un fournisseur. Un identifiant déclaré P2 n'est pas équivalent à un compte OAuth vérifié.
- Déconnexion locale : efface les jetons et les autorisations en cours dans MSS ; la révocation chez le fournisseur doit être effectuée aussi depuis ses paramètres (pas encore d'adaptateur de révocation). Les résultats précédemment importés ne sont pas supprimés. Une autorisation expirée peut être retirée puis refaite. Le renouvellement automatique des jetons est réservé à P4 ; aucun téléchargement automatique des matchs n'est effectué en P3.
- Le callback renvoie un message fixe : retourner dans MSS puis actualiser manuellement. Aucun redirect arbitraire, aucun secret dans le message. Le déploiement Supabase et le flux fournisseur réel doivent être testés avant mise en production.
- Les tentatives périmées sont purgées à la prochaine actualisation du statut du propriétaire (ou au remplacement/effacement de la tentative). Prévoir nettoyage périodique global et limites de débit en production selon trafic.

## Tests locaux
- `node --experimental-strip-types tools/test-match-connect-p3.ts`
- `node --experimental-strip-types tools/test-match-connect-p1.ts`
- `node --experimental-strip-types tools/test-competition-photos-matchconnect-p31.mjs`

## Recette sur environnement de test (avant activation réelle)
Vérifier : fournisseurs non configurés désactivés ; session déconnectée/refus d'un autre compte ; consentement refusé ; expiration et réutilisation du callback ; déconnexion pendant l'échange ; deux comptes tentant de lier le même identifiant externe ; isolation SQL anon/authenticated ; état vérifié après consentement et identité ; aucune donnée sensible dans réponse, historique ou sauvegarde ; retour web/Android. Cette recette n'a pas été exécutée contre un fournisseur réel.

## P4
Implémenter le premier adaptateur de matchs terminés à partir d'une documentation/autorisation partenaire réelle : rafraîchissement de jeton, pagination, conversion des données au format MSS, contrôle des deux identités et des règles, déduplication globale et sélection des résultats à importer. Aucun connecteur propriétaire n'est supposé fonctionnel avant cet accord.
